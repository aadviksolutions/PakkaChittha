import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireSuperAdmin, AuthError } from '@/lib/auth/guards';
import { getRestaurantPlatformControl, updatePlatformSetting } from '@/lib/admin/settings';

export async function GET() {
  try {
    await requireSuperAdmin();
    const control = await getRestaurantPlatformControl();

    const restaurantBusinesses = await prisma.business.findMany({
      where: {
        businessCategory: 'RESTAURANT',
        isDemo: false,
      },
      include: {
        subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 },
        branches: { where: { isActive: true } },
        _count: {
          select: {
            restaurantOrders: true,
            restaurantTables: true,
            menuItems: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalRestaurantOrders = restaurantBusinesses.reduce(
      (sum, b) => sum + b._count.restaurantOrders,
      0
    );

    return NextResponse.json({
      success: true,
      control,
      stats: {
        totalRestaurantBusinesses: restaurantBusinesses.length,
        totalRestaurantOrders,
      },
      businesses: restaurantBusinesses.map((b) => ({
        id: b.id,
        name: b.name,
        subcategory: b.tradeType || 'Restaurant',
        city: b.city,
        state: b.state,
        plan: b.subscriptions[0]?.plan || 'FREE_TRIAL',
        status: b.subscriptions[0]?.status || 'TRIALING',
        branchCount: b.branches.length,
        ordersCount: b._count.restaurantOrders,
        tablesCount: b._count.restaurantTables,
        menuCount: b._count.menuItems,
        createdAt: b.createdAt,
      })),
    });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to load restaurant controls' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminSession = await requireSuperAdmin();
    const body = await req.json();

    if (typeof body.restaurantModuleEnabled === 'boolean') {
      await updatePlatformSetting(
        adminSession,
        'restaurantModuleEnabled',
        String(body.restaurantModuleEnabled),
        'RESTAURANT_MODULE',
        'Toggled Restaurant Module globally'
      );
    }

    if (Array.isArray(body.enabledSubcategories)) {
      await updatePlatformSetting(
        adminSession,
        'restaurantEnabledSubcategories',
        JSON.stringify(body.enabledSubcategories),
        'RESTAURANT_MODULE',
        'Updated enabled restaurant subcategories'
      );
    }

    if (Array.isArray(body.enabledPlans)) {
      await updatePlatformSetting(
        adminSession,
        'restaurantEnabledPlans',
        JSON.stringify(body.enabledPlans),
        'RESTAURANT_MODULE',
        'Updated plan-based restaurant access'
      );
    }

    const updated = await getRestaurantPlatformControl();
    return NextResponse.json({ success: true, control: updated });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to update restaurant controls' }, { status: 400 });
  }
}
