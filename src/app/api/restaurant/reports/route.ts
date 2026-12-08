import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';
import { RawMaterialMovementType, RestaurantOrderStatus } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId');
    const startParam = searchParams.get('startDate');
    const endParam = searchParams.get('endDate');

    const now = new Date();
    const startDate = startParam
      ? new Date(startParam)
      : new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    const endDate = endParam
      ? new Date(endParam)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    if (endParam) endDate.setHours(23, 59, 59, 999);

    const orderWhere: any = {
      businessId: business.id,
      createdAt: { gte: startDate, lte: endDate },
      status: { not: RestaurantOrderStatus.CANCELLED },
    };
    if (branchId && branchId !== 'ALL') orderWhere.branchId = branchId;

    const [orders, menuItems, expensesAgg, wastageMovements, purchasesAgg] = await Promise.all([
      prisma.restaurantOrder.findMany({
        where: orderWhere,
        include: {
          table: true,
          items: {
            where: { isCancelled: false },
            include: { menuItem: { include: { category: true } } },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.menuItem.findMany({
        where: { businessId: business.id, isActive: true },
        include: { category: true },
      }),
      prisma.expense.aggregate({
        where: {
          businessId: business.id,
          expenseDate: { gte: startDate, lte: endDate },
        },
        _sum: { amount: true },
      }),
      prisma.rawMaterialMovement.findMany({
        where: {
          businessId: business.id,
          type: RawMaterialMovementType.WASTAGE,
          createdAt: { gte: startDate, lte: endDate },
        },
        include: { rawMaterial: true },
      }),
      prisma.purchase.aggregate({
        where: {
          businessId: business.id,
          purchaseDate: { gte: startDate, lte: endDate },
          status: 'RECEIVED',
        },
        _sum: { total: true },
      }),
    ]);

    // 1. Daily Sales & Monthly Sales
    const dailyMap = new Map<string, { date: string; orders: number; sales: number; tax: number }>();
    const itemMap = new Map<
      string,
      { name: string; category: string; qty: number; revenue: number; foodCost: number; profit: number }
    >();
    const categoryMap = new Map<string, { category: string; qty: number; revenue: number }>();
    const tableMap = new Map<string, { tableNumber: string; orders: number; revenue: number }>();
    const waiterMap = new Map<string, { waiterName: string; orders: number; revenue: number }>();
    const paymentMap = new Map<string, { method: string; amount: number; count: number }>();

    let totalPrepMinutes = 0;
    let prepSampleCount = 0;

    for (const ord of orders) {
      const dKey = ord.createdAt.toISOString().split('T')[0];
      const dCurr = dailyMap.get(dKey) || { date: dKey, orders: 0, sales: 0, tax: 0 };
      dCurr.orders += 1;
      dCurr.sales += ord.total;
      dCurr.tax += ord.taxTotal;
      dailyMap.set(dKey, dCurr);

      if (ord.table?.tableNumber) {
        const tCurr = tableMap.get(ord.table.tableNumber) || {
          tableNumber: ord.table.tableNumber,
          orders: 0,
          revenue: 0,
        };
        tCurr.orders += 1;
        tCurr.revenue += ord.total;
        tableMap.set(ord.table.tableNumber, tCurr);
      }

      const wName = ord.waiterName || 'Counter / Self';
      const wCurr = waiterMap.get(wName) || { waiterName: wName, orders: 0, revenue: 0 };
      wCurr.orders += 1;
      wCurr.revenue += ord.total;
      waiterMap.set(wName, wCurr);

      if (Array.isArray(ord.paymentSplits)) {
        for (const sp of ord.paymentSplits as Array<{ method?: string; amount?: number }>) {
          const m = sp.method || 'OTHER';
          const pCurr = paymentMap.get(m) || { method: m, amount: 0, count: 0 };
          pCurr.amount += Number(sp.amount) || 0;
          pCurr.count += 1;
          paymentMap.set(m, pCurr);
        }
      } else if (ord.paidAmount > 0) {
        const m = ord.paymentMethod || 'CASH';
        const pCurr = paymentMap.get(m) || { method: m, amount: 0, count: 0 };
        pCurr.amount += ord.paidAmount;
        pCurr.count += 1;
        paymentMap.set(m, pCurr);
      }

      for (const it of ord.items) {
        const catName = it.menuItem?.category?.name || 'Uncategorized';
        const unitCost = it.menuItem?.costPrice || 0;
        const foodCost = unitCost * it.quantity;

        const iKey = it.menuItemId || it.name;
        const iCurr = itemMap.get(iKey) || {
          name: it.name,
          category: catName,
          qty: 0,
          revenue: 0,
          foodCost: 0,
          profit: 0,
        };
        iCurr.qty += it.quantity;
        iCurr.revenue += it.lineTotal;
        iCurr.foodCost += foodCost;
        iCurr.profit = iCurr.revenue - iCurr.foodCost;
        itemMap.set(iKey, iCurr);

        const cCurr = categoryMap.get(catName) || { category: catName, qty: 0, revenue: 0 };
        cCurr.qty += it.quantity;
        cCurr.revenue += it.lineTotal;
        categoryMap.set(catName, cCurr);

        if (it.kotSentAt && it.readyAt) {
          const diffMin = (it.readyAt.getTime() - it.kotSentAt.getTime()) / 60000;
          if (diffMin >= 0 && diffMin < 180) {
            totalPrepMinutes += diffMin;
            prepSampleCount++;
          }
        }
      }
    }

    const totalRevenue = orders.reduce((s, o) => s + o.total, 0);
    const totalTax = orders.reduce((s, o) => s + o.taxTotal, 0);
    const cgstTotal = orders.reduce((s, o) => s + o.cgstTotal, 0);
    const sgstTotal = orders.reduce((s, o) => s + o.sgstTotal, 0);
    const igstTotal = orders.reduce((s, o) => s + o.igstTotal, 0);
    const totalExpenses = expensesAgg._sum?.amount || 0;
    const totalPurchases = purchasesAgg._sum.total || 0;

    const wastageReport = wastageMovements.map((w) => ({
      id: w.id,
      materialName: w.rawMaterial.name,
      quantityBase: Math.abs(w.quantity),
      displayQty: Number((Math.abs(w.quantity) / (w.rawMaterial.conversionFactor || 1)).toFixed(2)),
      displayUnit: w.rawMaterial.displayUnit,
      estimatedCost: Math.round(Math.abs(w.quantity) * (w.rawMaterial.costPerBaseUnit || 0) * 100) / 100,
      reason: w.reason,
      createdAt: w.createdAt,
    }));

    const totalWastageCost = wastageReport.reduce((s, w) => s + w.estimatedCost, 0);
    const totalFoodCost = Array.from(itemMap.values()).reduce((s, i) => s + i.foodCost, 0);

    return NextResponse.json({
      success: true,
      summary: {
        totalRevenue,
        totalOrders: orders.length,
        totalTax,
        cgstTotal,
        sgstTotal,
        igstTotal,
        totalExpenses,
        totalPurchases,
        totalFoodCost: Math.round(totalFoodCost * 100) / 100,
        totalWastageCost: Math.round(totalWastageCost * 100) / 100,
        estimatedNetProfit: Math.round((totalRevenue - totalExpenses - totalFoodCost - totalWastageCost) * 100) / 100,
        avgKitchenPrepMinutes:
          prepSampleCount > 0 ? Math.round((totalPrepMinutes / prepSampleCount) * 10) / 10 : 0,
      },
      dailySales: Array.from(dailyMap.values()),
      itemWiseSales: Array.from(itemMap.values()).sort((a, b) => b.revenue - a.revenue),
      categoryWiseSales: Array.from(categoryMap.values()).sort((a, b) => b.revenue - a.revenue),
      tableWiseSales: Array.from(tableMap.values()).sort((a, b) => b.revenue - a.revenue),
      waiterPerformance: Array.from(waiterMap.values()).sort((a, b) => b.revenue - a.revenue),
      paymentBreakdown: Array.from(paymentMap.values()),
      wastageReport,
      menuProfitability: menuItems.map((m) => ({
        id: m.id,
        name: m.name,
        category: m.category?.name || 'General',
        sellingPrice: m.sellingPrice,
        costPrice: m.costPrice,
        margin: m.sellingPrice - m.costPrice,
        marginPercent:
          m.sellingPrice > 0
            ? Math.round(((m.sellingPrice - m.costPrice) / m.sellingPrice) * 1000) / 10
            : 0,
      })),
    });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to generate restaurant reports' }, { status: 500 });
  }
}
