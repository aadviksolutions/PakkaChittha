import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';
import { RestaurantOrderStatus, TableStatus } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId');

    const floorWhere: any = { businessId: business.id, isActive: true };
    const tableWhere: any = { businessId: business.id, isActive: true };
    if (branchId && branchId !== 'ALL') {
      floorWhere.branchId = branchId;
      tableWhere.branchId = branchId;
    }

    let [floors, tables] = await Promise.all([
      prisma.restaurantFloor.findMany({
        where: floorWhere,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.restaurantTable.findMany({
        where: tableWhere,
        include: {
          floor: true,
          orders: {
            where: {
              status: {
                notIn: [RestaurantOrderStatus.COMPLETED, RestaurantOrderStatus.CANCELLED],
              },
            },
            include: { items: { where: { isCancelled: false } } },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { tableNumber: 'asc' },
      }),
    ]);

    if (floors.length === 0) {
      const defFloor = await prisma.restaurantFloor.create({
        data: {
          businessId: business.id,
          branchId: branchId && branchId !== 'ALL' ? branchId : business.activeBranchId || null,
          name: 'Main Dining',
          sortOrder: 0,
        },
      });
      floors = [defFloor];
    }

    return NextResponse.json({
      success: true,
      floors,
      tables: tables.map((t) => ({
        ...t,
        activeOrder: t.orders[0] || null,
      })),
    });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to load tables' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess(undefined, ['BUSINESS_OWNER', 'OWNER', 'MANAGER', 'OPERATOR']);
    const body = await req.json();

    if (body.entity === 'FLOOR') {
      const floor = await prisma.restaurantFloor.create({
        data: {
          businessId: business.id,
          branchId: body.branchId || business.activeBranchId || null,
          name: String(body.name || 'Floor').trim(),
          sortOrder: Number(body.sortOrder || 0),
        },
      });
      return NextResponse.json({ success: true, floor }, { status: 201 });
    }

    const tableNumber = String(body.tableNumber || '').trim();
    if (!tableNumber) {
      return NextResponse.json({ success: false, error: 'Table number is required' }, { status: 400 });
    }

    const table = await prisma.restaurantTable.create({
      data: {
        businessId: business.id,
        branchId: body.branchId || business.activeBranchId || null,
        floorId: body.floorId || null,
        tableNumber,
        name: body.name ? String(body.name).trim() : null,
        capacity: Math.max(1, Number(body.capacity) || 4),
        assignedWaiterId: body.assignedWaiterId || null,
        assignedWaiterName: body.assignedWaiterName || null,
        posX: Number(body.posX) || 0,
        posY: Number(body.posY) || 0,
      },
    });

    return NextResponse.json({ success: true, table }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    const msg = error instanceof Error ? error.message : 'Failed to create table';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const body = await req.json();

    // Transfer order from one table to another
    if (body.action === 'TRANSFER_ORDER') {
      const { fromTableId, toTableId, orderId } = body;
      await prisma.$transaction(async (tx) => {
        const order = await tx.restaurantOrder.findFirst({
          where: { id: orderId, businessId: business.id },
        });
        if (!order) throw new Error('Order not found');

        const destTable = await tx.restaurantTable.findFirst({
          where: { id: toTableId, businessId: business.id, isActive: true },
        });
        if (!destTable) throw new Error('Destination table not found');

        await tx.restaurantOrder.update({
          where: { id: order.id },
          data: { tableId: destTable.id },
        });

        await tx.restaurantTable.update({
          where: { id: destTable.id },
          data: { status: TableStatus.OCCUPIED },
        });

        if (fromTableId && fromTableId !== destTable.id) {
          await tx.restaurantTable.updateMany({
            where: { id: fromTableId, businessId: business.id },
            data: { status: TableStatus.AVAILABLE },
          });
        }
      });
      return NextResponse.json({ success: true });
    }

    // Merge tables onto a primary order
    if (body.action === 'MERGE_TABLES') {
      const { primaryOrderId, mergeTableIds } = body as {
        primaryOrderId: string;
        mergeTableIds: string[];
      };
      await prisma.$transaction(async (tx) => {
        const order = await tx.restaurantOrder.findFirst({
          where: { id: primaryOrderId, businessId: business.id },
        });
        if (!order) throw new Error('Primary order not found');

        const existingMerged = Array.isArray(order.mergedTableIds) ? order.mergedTableIds : [];
        const updatedMerged = Array.from(new Set([...existingMerged, ...mergeTableIds]));

        await tx.restaurantOrder.update({
          where: { id: order.id },
          data: { mergedTableIds: updatedMerged },
        });

        await tx.restaurantTable.updateMany({
          where: { id: { in: mergeTableIds }, businessId: business.id },
          data: { status: TableStatus.OCCUPIED },
        });
      });
      return NextResponse.json({ success: true });
    }

    if (!body.id) {
      return NextResponse.json({ success: false, error: 'Table ID required' }, { status: 400 });
    }

    const updated = await prisma.restaurantTable.updateMany({
      where: { id: body.id, businessId: business.id },
      data: {
        tableNumber: body.tableNumber ? String(body.tableNumber).trim() : undefined,
        name: body.name !== undefined ? (body.name ? String(body.name).trim() : null) : undefined,
        capacity: body.capacity !== undefined ? Math.max(1, Number(body.capacity)) : undefined,
        floorId: body.floorId !== undefined ? body.floorId : undefined,
        status: body.status ? (body.status as TableStatus) : undefined,
        assignedWaiterId: body.assignedWaiterId !== undefined ? body.assignedWaiterId : undefined,
        assignedWaiterName: body.assignedWaiterName !== undefined ? body.assignedWaiterName : undefined,
      },
    });

    return NextResponse.json({ success: true, updated });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to update table' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess(undefined, ['BUSINESS_OWNER', 'OWNER', 'MANAGER']);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const entity = searchParams.get('entity');

    if (!id) {
      return NextResponse.json({ success: false, error: 'ID required' }, { status: 400 });
    }

    if (entity === 'FLOOR') {
      await prisma.restaurantFloor.updateMany({
        where: { id, businessId: business.id },
        data: { isActive: false },
      });
    } else {
      await prisma.restaurantTable.updateMany({
        where: { id, businessId: business.id },
        data: { isActive: false },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to delete' }, { status: 400 });
  }
}
