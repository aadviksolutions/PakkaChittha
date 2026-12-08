import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';
import { ReservationStatus, TableStatus } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId');
    const dateParam = searchParams.get('date');

    const where: any = { businessId: business.id };
    if (branchId && branchId !== 'ALL') where.branchId = branchId;
    if (dateParam) {
      const d = new Date(dateParam);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0);
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
      where.reservationDate = { gte: start, lte: end };
    }

    const reservations = await prisma.reservation.findMany({
      where,
      include: { table: true },
      orderBy: [{ reservationDate: 'asc' }, { timeSlot: 'asc' }],
    });

    return NextResponse.json({ success: true, reservations });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to load reservations' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const body = await req.json();

    if (!body.customerName || !body.customerMobile || !body.reservationDate || !body.timeSlot) {
      return NextResponse.json(
        { success: false, error: 'Customer name, mobile, date, and time slot are required' },
        { status: 400 }
      );
    }

    const status = (body.status || 'CONFIRMED') as ReservationStatus;
    const reservation = await prisma.$transaction(async (tx) => {
      const created = await tx.reservation.create({
        data: {
          businessId: business.id,
          branchId: body.branchId || business.activeBranchId || null,
          tableId: body.tableId || null,
          customerName: String(body.customerName).trim(),
          customerMobile: String(body.customerMobile).trim(),
          customerEmail: body.customerEmail || null,
          reservationDate: new Date(body.reservationDate),
          timeSlot: String(body.timeSlot).trim(),
          guestCount: Math.max(1, Number(body.guestCount) || 2),
          status,
          notes: body.notes || null,
        },
        include: { table: true },
      });

      if (body.tableId && status === ReservationStatus.CONFIRMED) {
        await tx.restaurantTable.updateMany({
          where: { id: body.tableId, businessId: business.id, status: TableStatus.AVAILABLE },
          data: { status: TableStatus.RESERVED },
        });
      }

      return created;
    });

    return NextResponse.json({ success: true, reservation }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to create reservation' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const body = await req.json();
    const { id, status, tableId } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Reservation ID required' }, { status: 400 });
    }

    const existing = await prisma.reservation.findFirst({
      where: { id, businessId: business.id },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Reservation not found' }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.reservation.update({
        where: { id: existing.id },
        data: {
          status: status ? (status as ReservationStatus) : undefined,
          tableId: tableId !== undefined ? tableId : undefined,
        },
        include: { table: true },
      });

      const targetTableId = tableId !== undefined ? tableId : existing.tableId;
      if (targetTableId) {
        if (status === ReservationStatus.SEATED) {
          await tx.restaurantTable.updateMany({
            where: { id: targetTableId, businessId: business.id },
            data: { status: TableStatus.OCCUPIED },
          });
        } else if (
          status === ReservationStatus.CANCELLED ||
          status === ReservationStatus.COMPLETED ||
          status === ReservationStatus.NO_SHOW
        ) {
          await tx.restaurantTable.updateMany({
            where: { id: targetTableId, businessId: business.id, status: TableStatus.RESERVED },
            data: { status: TableStatus.AVAILABLE },
          });
        }
      }

      return res;
    });

    return NextResponse.json({ success: true, reservation: updated });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to update reservation' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ success: false, error: 'ID required' }, { status: 400 });

    await prisma.reservation.deleteMany({
      where: { id, businessId: business.id },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to delete reservation' }, { status: 400 });
  }
}
