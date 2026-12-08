import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';
import { KotStatus, RestaurantOrderStatus } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);
    const stationId = searchParams.get('stationId');
    const branchId = searchParams.get('branchId');

    const orderWhere: any = {
      businessId: business.id,
      status: {
        in: [
          RestaurantOrderStatus.NEW,
          RestaurantOrderStatus.ACCEPTED,
          RestaurantOrderStatus.PREPARING,
          RestaurantOrderStatus.READY,
        ],
      },
    };
    if (branchId && branchId !== 'ALL') orderWhere.branchId = branchId;

    const [stations, orders] = await Promise.all([
      prisma.kitchenStation.findMany({
        where: { businessId: business.id, isActive: true },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      }),
      prisma.restaurantOrder.findMany({
        where: orderWhere,
        include: {
          table: true,
          items: {
            where: {
              isCancelled: false,
              ...(stationId && stationId !== 'ALL' ? { kitchenStationId: stationId } : {}),
            },
            include: { kitchenStation: true },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: [{ isPriority: 'desc' }, { createdAt: 'asc' }],
      }),
    ]);

    return NextResponse.json({
      success: true,
      stations,
      orders: orders.filter((o) => o.items.length > 0),
    });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to load KDS queue' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const body = await req.json();

    if (body.action === 'TOGGLE_PRIORITY' && body.orderId) {
      const order = await prisma.restaurantOrder.findFirst({
        where: { id: body.orderId, businessId: business.id },
      });
      if (!order) return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
      const updated = await prisma.restaurantOrder.update({
        where: { id: order.id },
        data: { isPriority: !order.isPriority },
      });
      return NextResponse.json({ success: true, order: updated });
    }

    if (body.orderItemId && body.kotStatus) {
      const nextKotStatus = body.kotStatus as KotStatus;
      const now = new Date();
      await prisma.restaurantOrderItem.updateMany({
        where: { id: body.orderItemId, order: { businessId: business.id } },
        data: {
          kotStatus: nextKotStatus,
          readyAt: nextKotStatus === KotStatus.READY ? now : undefined,
          servedAt: nextKotStatus === KotStatus.SERVED ? now : undefined,
        },
      });
      return NextResponse.json({ success: true });
    }

    if (body.orderId && body.status) {
      const nextStatus = body.status as RestaurantOrderStatus;
      const now = new Date();

      await prisma.$transaction(async (tx) => {
        await tx.restaurantOrder.updateMany({
          where: { id: body.orderId, businessId: business.id },
          data: { status: nextStatus },
        });

        let mappedKot: KotStatus | null = null;
        if (nextStatus === RestaurantOrderStatus.PREPARING || nextStatus === RestaurantOrderStatus.ACCEPTED) {
          mappedKot = KotStatus.PREPARING;
        } else if (nextStatus === RestaurantOrderStatus.READY) {
          mappedKot = KotStatus.READY;
        } else if (nextStatus === RestaurantOrderStatus.SERVED) {
          mappedKot = KotStatus.SERVED;
        }

        if (mappedKot) {
          await tx.restaurantOrderItem.updateMany({
            where: { orderId: body.orderId, isCancelled: false },
            data: {
              kotStatus: mappedKot,
              readyAt: mappedKot === KotStatus.READY ? now : undefined,
              servedAt: mappedKot === KotStatus.SERVED ? now : undefined,
            },
          });
        }
      });

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: 'Invalid KDS payload' }, { status: 400 });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to update KDS status' }, { status: 400 });
  }
}
