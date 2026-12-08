import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';
import {
  KotStatus,
  RestaurantOrderStatus,
  RestaurantOrderType,
  TableStatus,
} from '@prisma/client';
import { generateKotNumber, generateRestaurantOrderNumber } from '@/lib/restaurant/orderNumber';
import {
  calculateRestaurantOrderTotals,
  settleRestaurantOrderToInvoice,
  PaymentSplitInput,
} from '@/lib/restaurant/billingEngine';
import {
  deductRecipeIngredientsForOrder,
  reverseRecipeIngredientsForOrderItem,
} from '@/lib/restaurant/recipeEngine';
import { autoPostPaymentVoucher, autoPostSalesVoucher } from '@/lib/accounting';

async function getOrCreateRestaurantConfig(businessId: string, tradeType?: string | null) {
  let config = await prisma.restaurantConfig.findUnique({ where: { businessId } });
  if (!config) {
    config = await prisma.restaurantConfig.create({
      data: { businessId, subcategory: tradeType || 'Restaurant' },
    });
  }
  return config;
}

export async function GET(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const orderType = searchParams.get('orderType');
    const branchId = searchParams.get('branchId');
    const tableId = searchParams.get('tableId');
    const limit = Math.min(100, Math.max(10, Number(searchParams.get('limit')) || 50));

    const where: any = { businessId: business.id };
    if (status && status !== 'ALL') {
      if (status === 'ACTIVE') {
        where.status = { notIn: [RestaurantOrderStatus.COMPLETED, RestaurantOrderStatus.CANCELLED] };
      } else {
        where.status = status;
      }
    }
    if (orderType && orderType !== 'ALL') where.orderType = orderType;
    if (branchId && branchId !== 'ALL') where.branchId = branchId;
    if (tableId) where.tableId = tableId;

    const orders = await prisma.restaurantOrder.findMany({
      where,
      include: {
        table: true,
        items: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return NextResponse.json({ success: true, orders });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to load orders' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { business, session } = await requireRestaurantAccess();
    const body = await req.json();

    const config = await getOrCreateRestaurantConfig(business.id, business.tradeType);
    const orderType = (body.orderType || 'DINE_IN') as RestaurantOrderType;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (rawItems.length === 0) {
      return NextResponse.json({ success: false, error: 'At least one item is required' }, { status: 400 });
    }

    const menuIds = rawItems.map((i: any) => i.menuItemId).filter(Boolean);
    const menuMap = new Map<string, any>();
    if (menuIds.length > 0) {
      const dbMenu = await prisma.menuItem.findMany({
        where: { id: { in: menuIds }, businessId: business.id },
      });
      for (const m of dbMenu) menuMap.set(m.id, m);
    }

    const defaultStation = await prisma.kitchenStation.findFirst({
      where: { businessId: business.id, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });

    const sendKotNow = body.sendKot !== false;

    const result = await prisma.$transaction(async (tx) => {
      const orderNumber = await generateRestaurantOrderNumber(tx, business.id, config.orderPrefix);
      const kotNumber = sendKotNow ? await generateKotNumber(tx, business.id, config.kotPrefix) : null;
      const now = new Date();

      const preparedItems = rawItems.map((it: any) => {
        const menu = it.menuItemId ? menuMap.get(it.menuItemId) : null;
        const unitPrice = Number(it.unitPrice ?? menu?.sellingPrice ?? 0);
        const addonsTotal = Array.isArray(it.addons)
          ? it.addons.reduce((s: number, a: any) => s + (Number(a.price) || 0), 0)
          : Number(it.addonsTotal || 0);
        const qty = Math.max(1, Number(it.quantity) || 1);
        const taxRate = config.enableGst ? Number(it.taxRate ?? menu?.taxRate ?? config.defaultGstRate) : 0;
        const lineSubtotal = (unitPrice + addonsTotal) * qty;
        const taxAmount = config.enableGst
          ? config.isTaxInclusive
            ? Math.round((lineSubtotal - lineSubtotal / (1 + taxRate / 100)) * 100) / 100
            : Math.round(((lineSubtotal * taxRate) / 100) * 100) / 100
          : 0;

        return {
          menuItemId: menu?.id || it.menuItemId || null,
          name: it.name || menu?.name || 'Custom Item',
          variantName: it.variantName || null,
          addons: it.addons || null,
          quantity: qty,
          unitPrice,
          addonsTotal,
          taxRate,
          taxAmount,
          lineTotal: config.isTaxInclusive ? lineSubtotal : lineSubtotal + taxAmount,
          specialInstructions: it.specialInstructions || null,
          kitchenStationId: menu?.kitchenStationId || defaultStation?.id || null,
          kotNumber,
          kotStatus: sendKotNow ? KotStatus.PENDING : KotStatus.PENDING,
          kotSentAt: sendKotNow ? now : null,
        };
      });

      const totals = calculateRestaurantOrderTotals({
        items: preparedItems,
        config,
        orderType,
        discountAmount: Number(body.discountAmount) || 0,
        discountType: body.discountType || 'AMOUNT',
        customPackagingCharge: body.packagingCharge !== undefined ? Number(body.packagingCharge) : undefined,
      });

      const order = await tx.restaurantOrder.create({
        data: {
          businessId: business.id,
          branchId: body.branchId || business.activeBranchId || null,
          orderNumber,
          orderType,
          status: sendKotNow ? RestaurantOrderStatus.PREPARING : RestaurantOrderStatus.NEW,
          tableId: body.tableId || null,
          waiterId: body.waiterId || session.user.id,
          waiterName: body.waiterName || session.user.name,
          customerId: body.customerId || null,
          customerName: body.customerName || 'Walk-in Guest',
          customerMobile: body.customerMobile || null,
          guestCount: Math.max(1, Number(body.guestCount) || 1),
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          discountType: body.discountType || 'AMOUNT',
          serviceCharge: totals.serviceCharge,
          packagingCharge: totals.packagingCharge,
          taxTotal: totals.taxTotal,
          cgstTotal: totals.cgstTotal,
          sgstTotal: totals.sgstTotal,
          igstTotal: totals.igstTotal,
          total: totals.total,
          balanceDue: totals.total,
          notes: body.notes || null,
          isPriority: Boolean(body.isPriority),
          items: {
            create: preparedItems,
          },
        },
        include: { items: true, table: true },
      });

      if (body.tableId && orderType === RestaurantOrderType.DINE_IN) {
        await tx.restaurantTable.updateMany({
          where: { id: body.tableId, businessId: business.id },
          data: {
            status: TableStatus.OCCUPIED,
            assignedWaiterId: body.waiterId || session.user.id,
            assignedWaiterName: body.waiterName || session.user.name,
          },
        });
      }

      if (sendKotNow) {
        await deductRecipeIngredientsForOrder(tx, {
          businessId: business.id,
          branchId: order.branchId,
          orderId: order.id,
          actorName: session.user.name,
        });
      }

      return order;
    });

    return NextResponse.json({ success: true, order: result }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    const msg = error instanceof Error ? error.message : 'Failed to create order';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { business, session } = await requireRestaurantAccess();
    const body = await req.json();
    const { action, orderId } = body;

    if (!orderId) {
      return NextResponse.json({ success: false, error: 'orderId required' }, { status: 400 });
    }

    const config = await getOrCreateRestaurantConfig(business.id, business.tradeType);

    // 1. SETTLE / BILL ORDER (generates Invoice + Payments + Accounting Voucher)
    if (action === 'SETTLE') {
      const payments = (Array.isArray(body.payments) ? body.payments : []) as PaymentSplitInput[];
      const settled = await settleRestaurantOrderToInvoice({
        businessId: business.id,
        userId: session.user.id,
        actorName: session.user.name,
        orderId,
        payments,
        customerName: body.customerName,
        customerMobile: body.customerMobile,
      });

      try {
        if (settled.invoice?.id) {
          await autoPostSalesVoucher(settled.invoice.id, business.id, undefined, session.user.id);
          for (const p of settled.payments) {
            await autoPostPaymentVoucher(p.id, business.id, undefined, session.user.id);
          }
        }
      } catch (e) {
        console.error('[Restaurant autoPostSalesVoucher] non-blocking:', e);
      }

      return NextResponse.json({ success: true, ...settled });
    }

    // 2. ADD ITEMS TO EXISTING ORDER + SEND KOT
    if (action === 'ADD_ITEMS') {
      const newItems = Array.isArray(body.items) ? body.items : [];
      if (newItems.length === 0) {
        return NextResponse.json({ success: false, error: 'No items provided' }, { status: 400 });
      }

      const updatedOrder = await prisma.$transaction(async (tx) => {
        const order = await tx.restaurantOrder.findFirst({
          where: { id: orderId, businessId: business.id },
          include: { items: true },
        });
        if (!order) throw new Error('Order not found');
        if (order.status === RestaurantOrderStatus.CANCELLED) {
          throw new Error('Cannot add items to a cancelled order');
        }

        const kotNumber = await generateKotNumber(tx, business.id, config.kotPrefix);
        const now = new Date();
        const defaultStation = await tx.kitchenStation.findFirst({
          where: { businessId: business.id, isActive: true },
          orderBy: [{ isDefault: 'desc' }],
        });

        for (const it of newItems) {
          const qty = Math.max(1, Number(it.quantity) || 1);
          const unitPrice = Number(it.unitPrice || 0);
          const addonsTotal = Number(it.addonsTotal || 0);
          const taxRate = config.enableGst ? Number(it.taxRate ?? config.defaultGstRate) : 0;
          const lineSubtotal = (unitPrice + addonsTotal) * qty;
          const taxAmount = config.enableGst
            ? config.isTaxInclusive
              ? Math.round((lineSubtotal - lineSubtotal / (1 + taxRate / 100)) * 100) / 100
              : Math.round(((lineSubtotal * taxRate) / 100) * 100) / 100
            : 0;

          await tx.restaurantOrderItem.create({
            data: {
              orderId: order.id,
              menuItemId: it.menuItemId || null,
              name: it.name,
              variantName: it.variantName || null,
              addons: it.addons || null,
              quantity: qty,
              unitPrice,
              addonsTotal,
              taxRate,
              taxAmount,
              lineTotal: config.isTaxInclusive ? lineSubtotal : lineSubtotal + taxAmount,
              specialInstructions: it.specialInstructions || null,
              kitchenStationId: it.kitchenStationId || defaultStation?.id || null,
              kotNumber,
              kotStatus: KotStatus.PENDING,
              kotSentAt: now,
            },
          });
        }

        const allItems = await tx.restaurantOrderItem.findMany({ where: { orderId: order.id } });
        const totals = calculateRestaurantOrderTotals({
          items: allItems,
          config,
          orderType: order.orderType,
          discountAmount: order.discountAmount,
          discountType: order.discountType,
        });

        await deductRecipeIngredientsForOrder(tx, {
          businessId: business.id,
          branchId: order.branchId,
          orderId: order.id,
          actorName: session.user.name,
        });

        return tx.restaurantOrder.update({
          where: { id: order.id },
          data: {
            ...totals,
            balanceDue: Math.max(0, totals.total - order.paidAmount),
            status:
              order.status === RestaurantOrderStatus.COMPLETED
                ? RestaurantOrderStatus.PREPARING
                : order.status,
          },
          include: { items: true, table: true },
        });
      });

      return NextResponse.json({ success: true, order: updatedOrder });
    }

    // 3. CANCEL INDIVIDUAL ITEM (reverses recipe deduction cleanly)
    if (action === 'CANCEL_ITEM') {
      const { orderItemId, reason } = body;
      const updatedOrder = await prisma.$transaction(async (tx) => {
        const item = await tx.restaurantOrderItem.findFirst({
          where: { id: orderItemId, orderId, order: { businessId: business.id } },
        });
        if (!item) throw new Error('Order item not found');

        await tx.restaurantOrderItem.update({
          where: { id: item.id },
          data: {
            isCancelled: true,
            kotStatus: KotStatus.CANCELLED,
            cancelReason: reason || 'Cancelled by staff',
          },
        });

        await reverseRecipeIngredientsForOrderItem(tx, {
          businessId: business.id,
          branchId: business.activeBranchId,
          orderId,
          orderItemId: item.id,
          actorName: session.user.name,
          reason: reason || 'Item cancelled',
        });

        const order = await tx.restaurantOrder.findUniqueOrThrow({
          where: { id: orderId },
          include: { items: true },
        });

        const totals = calculateRestaurantOrderTotals({
          items: order.items,
          config,
          orderType: order.orderType,
          discountAmount: order.discountAmount,
          discountType: order.discountType,
        });

        return tx.restaurantOrder.update({
          where: { id: order.id },
          data: {
            ...totals,
            balanceDue: Math.max(0, totals.total - order.paidAmount),
          },
          include: { items: true, table: true },
        });
      });
      return NextResponse.json({ success: true, order: updatedOrder });
    }

    // 4. UPDATE DISCOUNT OR QUANTITY
    if (action === 'UPDATE_DISCOUNT' || action === 'UPDATE_STATUS' || action === 'REOPEN') {
      const updatedOrder = await prisma.$transaction(async (tx) => {
        const order = await tx.restaurantOrder.findFirst({
          where: { id: orderId, businessId: business.id },
          include: { items: true },
        });
        if (!order) throw new Error('Order not found');

        if (action === 'UPDATE_DISCOUNT') {
          const totals = calculateRestaurantOrderTotals({
            items: order.items,
            config,
            orderType: order.orderType,
            discountAmount: Number(body.discountAmount) || 0,
            discountType: body.discountType || 'AMOUNT',
          });
          return tx.restaurantOrder.update({
            where: { id: order.id },
            data: {
              ...totals,
              discountType: body.discountType || 'AMOUNT',
              balanceDue: Math.max(0, totals.total - order.paidAmount),
            },
            include: { items: true, table: true },
          });
        }

        if (action === 'REOPEN') {
          if (order.tableId) {
            await tx.restaurantTable.updateMany({
              where: { id: order.tableId, businessId: business.id },
              data: { status: TableStatus.OCCUPIED },
            });
          }
          return tx.restaurantOrder.update({
            where: { id: order.id },
            data: {
              status: RestaurantOrderStatus.SERVED,
              completedAt: null,
            },
            include: { items: true, table: true },
          });
        }

        const nextStatus = body.status as RestaurantOrderStatus;
        if (nextStatus === RestaurantOrderStatus.CANCELLED) {
          for (const it of order.items) {
            if (it.inventoryDeducted) {
              await reverseRecipeIngredientsForOrderItem(tx, {
                businessId: business.id,
                branchId: order.branchId,
                orderId: order.id,
                orderItemId: it.id,
                actorName: session.user.name,
                reason: body.reason || 'Full order cancelled',
              });
            }
          }
          if (order.tableId) {
            await tx.restaurantTable.updateMany({
              where: { id: order.tableId, businessId: business.id },
              data: { status: TableStatus.AVAILABLE },
            });
          }
          if (order.invoiceId) {
            await tx.invoice.updateMany({
              where: { id: order.invoiceId, businessId: business.id },
              data: {
                status: 'CANCELLED',
                cancelledAt: new Date(),
                cancellationReason: body.reason || 'Restaurant order cancelled/refunded',
                cancelledBy: session.user.name,
              },
            });
          }
        }

        return tx.restaurantOrder.update({
          where: { id: order.id },
          data: {
            status: nextStatus,
            cancelledAt: nextStatus === RestaurantOrderStatus.CANCELLED ? new Date() : undefined,
            cancelReason: body.reason || undefined,
          },
          include: { items: true, table: true },
        });
      });

      return NextResponse.json({ success: true, order: updatedOrder });
    }

    // 5. MERGE ORDERS (combines sourceOrderId items into orderId)
    if (action === 'MERGE_ORDERS' && body.sourceOrderId) {
      const merged = await prisma.$transaction(async (tx) => {
        const primary = await tx.restaurantOrder.findFirst({
          where: { id: orderId, businessId: business.id },
        });
        const source = await tx.restaurantOrder.findFirst({
          where: { id: body.sourceOrderId, businessId: business.id },
        });
        if (!primary || !source) throw new Error('Orders not found');

        await tx.restaurantOrderItem.updateMany({
          where: { orderId: source.id },
          data: { orderId: primary.id },
        });

        await tx.restaurantOrder.update({
          where: { id: source.id },
          data: { status: RestaurantOrderStatus.CANCELLED, cancelReason: `Merged into ${primary.orderNumber}` },
        });

        if (source.tableId && source.tableId !== primary.tableId) {
          const mergedIds = Array.from(new Set([...(primary.mergedTableIds || []), source.tableId]));
          await tx.restaurantOrder.update({
            where: { id: primary.id },
            data: { mergedTableIds: mergedIds },
          });
        }

        const allItems = await tx.restaurantOrderItem.findMany({ where: { orderId: primary.id } });
        const totals = calculateRestaurantOrderTotals({
          items: allItems,
          config,
          orderType: primary.orderType,
          discountAmount: primary.discountAmount,
          discountType: primary.discountType,
        });

        return tx.restaurantOrder.update({
          where: { id: primary.id },
          data: {
            ...totals,
            balanceDue: Math.max(0, totals.total - primary.paidAmount),
          },
          include: { items: true, table: true },
        });
      });

      return NextResponse.json({ success: true, order: merged });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    const msg = error instanceof Error ? error.message : 'Failed to update order';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}
