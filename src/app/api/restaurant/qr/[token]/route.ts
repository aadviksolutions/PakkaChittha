import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { KotStatus, RestaurantOrderStatus, RestaurantOrderType, TableStatus } from '@prisma/client';
import { generateKotNumber, generateRestaurantOrderNumber } from '@/lib/restaurant/orderNumber';
import { calculateRestaurantOrderTotals } from '@/lib/restaurant/billingEngine';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const table = await prisma.restaurantTable.findUnique({
      where: { qrToken: token },
      include: {
        business: {
          include: {
            restaurantConfig: true,
          },
        },
        floor: true,
      },
    });

    if (!table || !table.isActive) {
      return NextResponse.json({ success: false, error: 'Invalid or inactive QR table' }, { status: 404 });
    }

    const config = table.business.restaurantConfig;
    if (config && !config.qrMenuVisible) {
      return NextResponse.json({ success: false, error: 'Digital menu is currently paused by the restaurant.' }, { status: 403 });
    }

    const [categories, items] = await Promise.all([
      prisma.menuCategory.findMany({
        where: { businessId: table.businessId, isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.menuItem.findMany({
        where: {
          businessId: table.businessId,
          isActive: true,
          isAvailable: true,
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
    ]);

    return NextResponse.json({
      success: true,
      restaurant: {
        id: table.business.id,
        name: table.business.name,
        logoUrl: table.business.logoUrl,
        city: table.business.city,
        phone: table.business.phone,
        upiId: table.business.bankUpiId,
      },
      table: {
        id: table.id,
        tableNumber: table.tableNumber,
        name: table.name,
        floorName: table.floor?.name || 'Main Dining',
      },
      config: {
        qrOrderingEnabled: config?.qrOrderingEnabled !== false,
        qrRequireLogin: Boolean(config?.qrRequireLogin),
        qrPaymentMode: config?.qrPaymentMode || 'PAY_AFTER_SERVICE',
        enableGst: Boolean(config?.enableGst),
        defaultGstRate: config?.defaultGstRate ?? 5,
      },
      categories,
      items,
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to load QR menu' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const body = await req.json();

    const table = await prisma.restaurantTable.findUnique({
      where: { qrToken: token },
      include: {
        business: {
          include: { restaurantConfig: true },
        },
      },
    });

    if (!table || !table.isActive) {
      return NextResponse.json({ success: false, error: 'Invalid QR table' }, { status: 404 });
    }

    const config = table.business.restaurantConfig;
    if (config && !config.qrOrderingEnabled) {
      return NextResponse.json(
        { success: false, error: 'Self-ordering via QR is currently disabled. Please call a waiter.' },
        { status: 403 }
      );
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return NextResponse.json({ success: false, error: 'Your cart is empty' }, { status: 400 });
    }

    const menuIds = rawItems.map((i: any) => i.menuItemId).filter(Boolean);
    const dbItems = await prisma.menuItem.findMany({
      where: { id: { in: menuIds }, businessId: table.businessId, isActive: true, isAvailable: true },
    });
    const menuMap = new Map(dbItems.map((m) => [m.id, m]));

    const defaultStation = await prisma.kitchenStation.findFirst({
      where: { businessId: table.businessId, isActive: true },
      orderBy: [{ isDefault: 'desc' }],
    });

    const effectiveConfig = config || {
      enableGst: false,
      defaultGstRate: 5,
      isTaxInclusive: false,
      enableServiceCharge: false,
      serviceChargePercent: 5,
      enablePackagingCharge: false,
      defaultPackagingCharge: 0,
      kotPrefix: 'KOT',
      orderPrefix: 'ORD',
      qrPaymentMode: 'PAY_AFTER_SERVICE',
    };

    const order = await prisma.$transaction(async (tx) => {
      const orderNumber = await generateRestaurantOrderNumber(
        tx,
        table.businessId,
        effectiveConfig.orderPrefix
      );
      const kotNumber = await generateKotNumber(tx, table.businessId, effectiveConfig.kotPrefix);
      const now = new Date();

      const preparedItems = rawItems
        .filter((it: any) => menuMap.has(it.menuItemId))
        .map((it: any) => {
          const menu = menuMap.get(it.menuItemId)!;
          const unitPrice = Number(it.unitPrice ?? menu.sellingPrice);
          const qty = Math.max(1, Number(it.quantity) || 1);
          const addonsTotal = Array.isArray(it.addons)
            ? it.addons.reduce((s: number, a: any) => s + (Number(a.price) || 0), 0)
            : 0;
          const taxRate = effectiveConfig.enableGst ? menu.taxRate : 0;
          const lineSub = (unitPrice + addonsTotal) * qty;
          const taxAmount = effectiveConfig.enableGst
            ? effectiveConfig.isTaxInclusive
              ? Math.round((lineSub - lineSub / (1 + taxRate / 100)) * 100) / 100
              : Math.round(((lineSub * taxRate) / 100) * 100) / 100
            : 0;

          return {
            menuItemId: menu.id,
            name: menu.name,
            variantName: it.variantName || null,
            addons: it.addons || null,
            quantity: qty,
            unitPrice,
            addonsTotal,
            taxRate,
            taxAmount,
            lineTotal: effectiveConfig.isTaxInclusive ? lineSub : lineSub + taxAmount,
            specialInstructions: it.specialInstructions || null,
            kitchenStationId: menu.kitchenStationId || defaultStation?.id || null,
            kotNumber,
            kotStatus: KotStatus.PENDING,
            kotSentAt: now,
          };
        });

      if (preparedItems.length === 0) {
        throw new Error('No valid available items in cart');
      }

      const totals = calculateRestaurantOrderTotals({
        items: preparedItems,
        config: effectiveConfig,
        orderType: 'DINE_IN',
      });

      const createdOrder = await tx.restaurantOrder.create({
        data: {
          businessId: table.businessId,
          branchId: table.branchId,
          orderNumber,
          orderType: RestaurantOrderType.QR_ORDER,
          status: RestaurantOrderStatus.NEW,
          tableId: table.id,
          customerName: body.customerName ? String(body.customerName).trim() : `Table ${table.tableNumber} Guest`,
          customerMobile: body.customerMobile ? String(body.customerMobile).trim() : null,
          isQrOrder: true,
          qrPaymentPreference: body.paymentPreference || effectiveConfig.qrPaymentMode,
          notes: body.notes || null,
          ...totals,
          balanceDue: totals.total,
          items: {
            create: preparedItems,
          },
        },
        include: { items: true, table: true },
      });

      await tx.restaurantTable.update({
        where: { id: table.id },
        data: { status: TableStatus.OCCUPIED },
      });

      return createdOrder;
    });

    return NextResponse.json({ success: true, order }, { status: 201 });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to place QR order';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}
