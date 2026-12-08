import prisma from '@/lib/prisma';
import { round2, GstType } from '@/lib/billing/calculator';
import { generateInvoiceNumber } from '@/lib/billing/sequence';
import { InvoiceStatus, PaymentMethod, RestaurantOrderStatus, TableStatus, GstType as PrismaGstType } from '@prisma/client';
import { deductRecipeIngredientsForOrder } from './recipeEngine';

export interface RestaurantTaxConfigLike {
  enableGst: boolean;
  defaultGstRate: number;
  isTaxInclusive: boolean;
  enableServiceCharge: boolean;
  serviceChargePercent: number;
  enablePackagingCharge: boolean;
  defaultPackagingCharge: number;
}

export interface OrderItemCalcInput {
  quantity: number;
  unitPrice: number;
  addonsTotal?: number;
  taxRate?: number;
  isCancelled?: boolean;
}

/**
 * Calculates Restaurant Order totals strictly respecting configurable business settings.
 * Never forces GST, service charge, or packaging charge unless enabled in RestaurantConfig.
 */
export function calculateRestaurantOrderTotals(params: {
  items: OrderItemCalcInput[];
  config: RestaurantTaxConfigLike;
  orderType: string;
  discountAmount?: number;
  discountType?: string;
  gstType?: GstType;
  customPackagingCharge?: number;
}) {
  const {
    items,
    config,
    orderType,
    discountAmount = 0,
    discountType = 'AMOUNT',
    gstType = 'CGST_SGST',
    customPackagingCharge,
  } = params;

  const activeItems = items.filter((i) => !i.isCancelled);
  let subtotal = 0;

  for (const item of activeItems) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const lineUnit = (Number(item.unitPrice) || 0) + (Number(item.addonsTotal) || 0);
    subtotal = round2(subtotal + round2(qty * lineUnit));
  }

  let computedDiscount = 0;
  if (discountType === 'PERCENTAGE') {
    const pct = Math.min(100, Math.max(0, Number(discountAmount) || 0));
    computedDiscount = round2((subtotal * pct) / 100);
  } else {
    computedDiscount = Math.min(subtotal, Math.max(0, Number(discountAmount) || 0));
  }

  const discountedSubtotal = round2(Math.max(0, subtotal - computedDiscount));

  // Service Charge (only on DINE_IN when enabled in settings)
  const serviceCharge =
    config.enableServiceCharge && orderType === 'DINE_IN'
      ? round2((discountedSubtotal * Math.max(0, config.serviceChargePercent)) / 100)
      : 0;

  // Packaging Charge (only on TAKEAWAY / DELIVERY / ONLINE when enabled in settings)
  const isParcel = orderType === 'TAKEAWAY' || orderType === 'DELIVERY' || orderType === 'ONLINE';
  const packagingCharge =
    config.enablePackagingCharge && isParcel
      ? round2(
          customPackagingCharge !== undefined
            ? Math.max(0, customPackagingCharge)
            : Math.max(0, config.defaultPackagingCharge)
        )
      : 0;

  // GST calculation (only if config.enableGst is true!)
  let taxTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  if (config.enableGst && gstType !== 'EXEMPT') {
    const discountRatio = subtotal > 0 ? discountedSubtotal / subtotal : 1;

    for (const item of activeItems) {
      const qty = Math.max(0, Number(item.quantity) || 0);
      const lineRaw = round2(qty * ((Number(item.unitPrice) || 0) + (Number(item.addonsTotal) || 0)));
      const lineNet = round2(lineRaw * discountRatio);
      const rate = item.taxRate !== undefined ? Number(item.taxRate) : config.defaultGstRate;

      if (rate > 0) {
        if (config.isTaxInclusive) {
          const taxable = round2(lineNet / (1 + rate / 100));
          taxTotal = round2(taxTotal + round2(lineNet - taxable));
        } else {
          taxTotal = round2(taxTotal + round2((lineNet * rate) / 100));
        }
      }
    }

    if (gstType === 'IGST') {
      igstTotal = taxTotal;
    } else {
      cgstTotal = round2(taxTotal / 2);
      sgstTotal = round2(taxTotal - cgstTotal);
    }
  }

  const preRoundTotal = config.isTaxInclusive
    ? round2(discountedSubtotal + serviceCharge + packagingCharge)
    : round2(discountedSubtotal + serviceCharge + packagingCharge + taxTotal);

  const total = Math.round(preRoundTotal);

  return {
    subtotal,
    discountAmount: computedDiscount,
    serviceCharge,
    packagingCharge,
    taxTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    total,
  };
}

export interface PaymentSplitInput {
  method: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'OTHER';
  amount: number;
  reference?: string;
}

function mapToPrismaPaymentMethod(method: string): PaymentMethod {
  switch (method.toUpperCase()) {
    case 'CASH':
      return PaymentMethod.CASH;
    case 'UPI':
      return PaymentMethod.UPI;
    case 'CARD':
    case 'BANK':
    case 'BANK_TRANSFER':
      return PaymentMethod.BANK_TRANSFER;
    default:
      return PaymentMethod.OTHER;
  }
}

/**
 * Settles a RestaurantOrder by creating an official PakkaChittha Invoice,
 * recording split/partial payments, deducting recipe inventory, updating
 * loyalty points, and freeing the table.
 */
export async function settleRestaurantOrderToInvoice(params: {
  businessId: string;
  userId: string;
  actorName: string;
  orderId: string;
  payments: PaymentSplitInput[];
  customerName?: string;
  customerMobile?: string;
  gstType?: GstType;
}) {
  const {
    businessId,
    userId,
    actorName,
    orderId,
    payments,
    customerName,
    customerMobile,
    gstType = 'CGST_SGST',
  } = params;

  return prisma.$transaction(async (tx) => {
    const order = await tx.restaurantOrder.findFirst({
      where: { id: orderId, businessId },
      include: {
        items: { where: { isCancelled: false } },
        table: true,
      },
    });

    if (!order) {
      throw new Error('Restaurant order not found.');
    }
    if (order.status === RestaurantOrderStatus.CANCELLED) {
      throw new Error('Cannot bill a cancelled order.');
    }
    if (order.items.length === 0) {
      throw new Error('Order has no active items to bill.');
    }

    const business = await tx.business.findUnique({ where: { id: businessId } });
    if (!business) throw new Error('Business not found.');

    const config = await tx.restaurantConfig.findUnique({ where: { businessId } });

    // Resolve or create Customer for Invoice
    let targetCustomerId = order.customerId;
    const finalCustomerName = (customerName || order.customerName || 'Walk-in Guest').trim();
    const finalCustomerMobile = (customerMobile || order.customerMobile || '0000000000').trim();

    if (!targetCustomerId) {
      if (finalCustomerMobile !== '0000000000') {
        const existingCust = await tx.customer.findFirst({
          where: { businessId, mobile: finalCustomerMobile },
        });
        if (existingCust) {
          targetCustomerId = existingCust.id;
        }
      }
      if (!targetCustomerId) {
        const walkIn = await tx.customer.findFirst({
          where: { businessId, name: finalCustomerName, mobile: finalCustomerMobile },
        });
        if (walkIn) {
          targetCustomerId = walkIn.id;
        } else {
          const createdCust = await tx.customer.create({
            data: {
              businessId,
              name: finalCustomerName,
              mobile: finalCustomerMobile,
            },
          });
          targetCustomerId = createdCust.id;
        }
      }
    }

    const validPayments = payments.filter((p) => Number(p.amount) > 0);
    const newlyPaid = round2(validPayments.reduce((sum, p) => sum + Number(p.amount), 0));
    const totalPaid = round2((order.paidAmount || 0) + newlyPaid);
    const balanceDue = round2(Math.max(0, order.total - totalPaid));
    const invoiceStatus =
      balanceDue <= 0
        ? InvoiceStatus.PAID
        : totalPaid > 0
        ? InvoiceStatus.PARTIAL
        : InvoiceStatus.UNPAID;

    let invoiceId = order.invoiceId;
    let invoiceRecord: any = null;

    if (!invoiceId) {
      const invoiceNumber = await generateInvoiceNumber(tx, businessId);
      const now = new Date();

      const invoiceItemsData = order.items.map((it) => {
        const rate = round2((it.unitPrice || 0) + (it.addonsTotal || 0));
        const itemTaxRate = config?.enableGst ? it.taxRate : 0;
        return {
          hsnCode: '996331',
          description: `${it.name}${it.variantName ? ` (${it.variantName})` : ''}`,
          quantity: it.quantity,
          unit: 'Plate',
          rate,
          discount: 0,
          discountType: 'AMOUNT',
          taxRate: itemTaxRate,
          taxAmount: it.taxAmount,
          cgstRate: gstType === 'IGST' ? 0 : itemTaxRate / 2,
          cgstAmount: gstType === 'IGST' ? 0 : round2(it.taxAmount / 2),
          sgstRate: gstType === 'IGST' ? 0 : itemTaxRate / 2,
          sgstAmount: gstType === 'IGST' ? 0 : round2(it.taxAmount / 2),
          igstRate: gstType === 'IGST' ? itemTaxRate : 0,
          igstAmount: gstType === 'IGST' ? it.taxAmount : 0,
          lineTotal: it.lineTotal,
        };
      });

      if (order.serviceCharge > 0) {
        invoiceItemsData.push({
          hsnCode: '996331',
          description: 'Restaurant Service Charge',
          quantity: 1,
          unit: 'Srv',
          rate: order.serviceCharge,
          discount: 0,
          discountType: 'AMOUNT',
          taxRate: 0,
          taxAmount: 0,
          cgstRate: 0,
          cgstAmount: 0,
          sgstRate: 0,
          sgstAmount: 0,
          igstRate: 0,
          igstAmount: 0,
          lineTotal: order.serviceCharge,
        });
      }

      if (order.packagingCharge > 0) {
        invoiceItemsData.push({
          hsnCode: '996331',
          description: 'Packaging / Parcel Charge',
          quantity: 1,
          unit: 'Srv',
          rate: order.packagingCharge,
          discount: 0,
          discountType: 'AMOUNT',
          taxRate: 0,
          taxAmount: 0,
          cgstRate: 0,
          cgstAmount: 0,
          sgstRate: 0,
          sgstAmount: 0,
          igstRate: 0,
          igstAmount: 0,
          lineTotal: order.packagingCharge,
        });
      }

      invoiceRecord = await tx.invoice.create({
        data: {
          businessId,
          customerId: targetCustomerId,
          invoiceNumber,
          invoiceDate: now,
          dueDate: now,
          status: invoiceStatus,
          gstType: config?.enableGst ? gstType : PrismaGstType.EXEMPT,
          isTaxInclusive: Boolean(config?.isTaxInclusive),
          isGstInvoice: Boolean(config?.enableGst),
          subtotal: order.subtotal,
          discountTotal: order.discountAmount,
          taxTotal: order.taxTotal,
          cgstTotal: order.cgstTotal,
          sgstTotal: order.sgstTotal,
          igstTotal: order.igstTotal,
          rounding: 0,
          total: order.total,
          paidAmount: Math.min(totalPaid, order.total),
          balanceDue,
          customerName: finalCustomerName,
          customerMobile: finalCustomerMobile,
          businessName: business.name,
          businessGstin: business.gstin,
          businessAddress: business.address,
          businessLogoUrl: business.logoUrl,
          notes: `Restaurant ${order.orderType} Order #${order.orderNumber}${order.table ? ` (Table ${order.table.tableNumber})` : ''}`,
          items: {
            create: invoiceItemsData,
          },
        },
        include: { items: true },
      });

      invoiceId = invoiceRecord.id;
    } else {
      invoiceRecord = await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          status: invoiceStatus,
          paidAmount: Math.min(totalPaid, order.total),
          balanceDue,
        },
        include: { items: true },
      });
    }

    // Record each split payment
    const createdPayments = [];
    for (const split of validPayments) {
      const pmt = await tx.payment.create({
        data: {
          businessId,
          invoiceId: invoiceId!,
          customerId: targetCustomerId,
          amount: round2(Number(split.amount)),
          paymentMethod: mapToPrismaPaymentMethod(split.method),
          referenceNumber: split.reference || null,
          notes: `Restaurant POS payment for ${order.orderNumber} (${split.method})`,
        },
      });
      createdPayments.push(pmt);
    }

    // Deduct recipe raw materials safely (idempotent)
    await deductRecipeIngredientsForOrder(tx, {
      businessId,
      branchId: order.branchId,
      orderId: order.id,
      actorName,
    });

    // Update Restaurant Order
    const isCompleted = balanceDue <= 0 || validPayments.length > 0;
    const updatedOrder = await tx.restaurantOrder.update({
      where: { id: order.id },
      data: {
        customerId: targetCustomerId,
        customerName: finalCustomerName,
        customerMobile: finalCustomerMobile,
        invoiceId,
        paidAmount: totalPaid,
        balanceDue,
        paymentMethod: validPayments.map((p) => p.method).join('+') || order.paymentMethod,
        paymentSplits: validPayments.length > 0 ? (validPayments as any) : order.paymentSplits,
        status: balanceDue <= 0 ? RestaurantOrderStatus.COMPLETED : order.status,
        completedAt: balanceDue <= 0 ? new Date() : order.completedAt,
      },
      include: { items: true, table: true },
    });

    // Free or mark table cleaning if completed Dine-In
    if (balanceDue <= 0 && order.tableId) {
      await tx.restaurantTable.update({
        where: { id: order.tableId },
        data: { status: TableStatus.AVAILABLE },
      });
      if (order.mergedTableIds && order.mergedTableIds.length > 0) {
        await tx.restaurantTable.updateMany({
          where: { id: { in: order.mergedTableIds }, businessId },
          data: { status: TableStatus.AVAILABLE },
        });
      }
    }

    // Update customer loyalty profile if real customer
    if (finalCustomerMobile !== '0000000000' && isCompleted) {
      const earnedPoints = Math.floor(order.total / 100);
      await tx.restaurantCustomerProfile.upsert({
        where: { customerId: targetCustomerId },
        update: {
          loyaltyPoints: { increment: earnedPoints },
          totalOrders: { increment: 1 },
          totalSpent: { increment: order.total },
        },
        create: {
          businessId,
          customerId: targetCustomerId,
          loyaltyPoints: earnedPoints,
          totalOrders: 1,
          totalSpent: order.total,
        },
      });
    }

    return {
      order: updatedOrder,
      invoice: invoiceRecord,
      payments: createdPayments,
    };
  });
}
