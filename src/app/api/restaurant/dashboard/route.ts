import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';
import { RestaurantOrderStatus, RestaurantOrderType, TableStatus } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);

    const period = searchParams.get('period') || 'today'; // today | week | month | custom
    const branchIdParam = searchParams.get('branchId');
    const branchFilter =
      branchIdParam && branchIdParam !== 'ALL' ? branchIdParam : undefined;

    const now = new Date();
    let startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    let endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (period === 'week') {
      startDate = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      startDate.setHours(0, 0, 0, 0);
    } else if (period === 'month') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    } else if (period === 'custom') {
      const s = searchParams.get('startDate');
      const e = searchParams.get('endDate');
      if (s) startDate = new Date(s);
      if (e) {
        endDate = new Date(e);
        endDate.setHours(23, 59, 59, 999);
      }
    }

    const orderWhere: any = {
      businessId: business.id,
      createdAt: { gte: startDate, lte: endDate },
      status: { not: RestaurantOrderStatus.CANCELLED },
    };
    if (branchFilter) orderWhere.branchId = branchFilter;

    const [orders, tables, pendingKdsItems, expensesAgg, rawMaterials] = await Promise.all([
      prisma.restaurantOrder.findMany({
        where: orderWhere,
        include: {
          items: { where: { isCancelled: false } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.restaurantTable.findMany({
        where: {
          businessId: business.id,
          isActive: true,
          ...(branchFilter ? { branchId: branchFilter } : {}),
        },
      }),
      prisma.restaurantOrderItem.count({
        where: {
          order: {
            businessId: business.id,
            ...(branchFilter ? { branchId: branchFilter } : {}),
            status: { notIn: [RestaurantOrderStatus.COMPLETED, RestaurantOrderStatus.CANCELLED] },
          },
          isCancelled: false,
          kotStatus: { in: ['PENDING', 'PREPARING'] },
        },
      }),
      prisma.expense.aggregate({
        where: {
          businessId: business.id,
          expenseDate: { gte: startDate, lte: endDate },
        },
        _sum: { amount: true },
      }),
      prisma.rawMaterial.findMany({
        where: { businessId: business.id, isActive: true },
        orderBy: { currentStock: 'asc' },
      }),
    ]);

    const totalSales = orders.reduce((sum, o) => sum + (o.total || 0), 0);
    const totalCollections = orders.reduce((sum, o) => sum + (o.paidAmount || 0), 0);
    const totalOrders = orders.length;
    const dineInOrders = orders.filter((o) => o.orderType === RestaurantOrderType.DINE_IN).length;
    const takeawayOrders = orders.filter((o) => o.orderType === RestaurantOrderType.TAKEAWAY || o.orderType === RestaurantOrderType.COUNTER).length;
    const deliveryOrders = orders.filter((o) => o.orderType === RestaurantOrderType.DELIVERY || o.orderType === RestaurantOrderType.ONLINE).length;

    const runningTables = tables.filter((t) => t.status === TableStatus.OCCUPIED).length;
    const availableTables = tables.filter((t) => t.status === TableStatus.AVAILABLE).length;
    const reservedTables = tables.filter((t) => t.status === TableStatus.RESERVED).length;

    const expenses = expensesAgg._sum?.amount || 0;
    const estimatedProfit = Math.round((totalSales - expenses) * 100) / 100;

    // Best-selling products
    const productMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    for (const ord of orders) {
      for (const item of ord.items) {
        const key = item.menuItemId || item.name;
        const curr = productMap.get(key) || { name: item.name, quantity: 0, revenue: 0 };
        curr.quantity += item.quantity;
        curr.revenue += item.lineTotal;
        productMap.set(key, curr);
      }
    }
    const bestSellingProducts = Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 6);

    // Low-stock ingredients
    const lowStockIngredients = rawMaterials
      .filter((r) => r.currentStock <= r.lowStockAlert)
      .slice(0, 8)
      .map((r) => ({
        id: r.id,
        name: r.name,
        currentStockDisplay: Number((r.currentStock / (r.conversionFactor || 1)).toFixed(2)),
        lowStockDisplay: Number((r.lowStockAlert / (r.conversionFactor || 1)).toFixed(2)),
        displayUnit: r.displayUnit,
      }));

    return NextResponse.json({
      success: true,
      kpis: {
        totalSales,
        totalOrders,
        dineInOrders,
        takeawayOrders,
        deliveryOrders,
        runningTables,
        availableTables,
        reservedTables,
        totalTables: tables.length,
        pendingKitchenOrders: pendingKdsItems,
        totalCollections,
        expenses,
        estimatedProfit,
      },
      bestSellingProducts,
      lowStockIngredients,
      recentOrders: orders.slice(0, 8).map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        orderType: o.orderType,
        status: o.status,
        total: o.total,
        paidAmount: o.paidAmount,
        createdAt: o.createdAt,
        itemCount: o.items.length,
      })),
    });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    console.error('Restaurant dashboard error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load restaurant dashboard' }, { status: 500 });
  }
}
