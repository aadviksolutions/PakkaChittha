import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentSession } from '@/lib/auth/session';
import { isRestaurantTradeType } from '@/lib/categories/moduleConfig';

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const businessName = String(body.businessName || '').trim();
    const tradeType = String(body.tradeType || '').trim();
    const city = String(body.city || '').trim() || 'Raipur';
    const state = String(body.state || '').trim() || 'Chhattisgarh';
    const gstin = body.gstin ? String(body.gstin).trim().toUpperCase() : null;

    if (name.length < 2) {
      return NextResponse.json({ success: false, error: 'Full name is required.' }, { status: 400 });
    }
    if (phone.replace(/\D/g, '').length < 10) {
      return NextResponse.json({ success: false, error: 'Valid 10-digit mobile number is required.' }, { status: 400 });
    }
    if (businessName.length < 2) {
      return NextResponse.json({ success: false, error: 'Business name is required.' }, { status: 400 });
    }
    if (!tradeType) {
      return NextResponse.json({ success: false, error: 'Business category is required.' }, { status: 400 });
    }

    const businessCategory = isRestaurantTradeType(tradeType) ? 'RESTAURANT' : 'GENERAL';

    await prisma.user.update({
      where: { id: session.user.id },
      data: { name, phone },
    });

    if (session.activeBusiness) {
      await prisma.business.update({
        where: { id: session.activeBusiness.id },
        data: {
          name: businessName,
          legalName: businessName,
          tradeType,
          businessCategory,
          city,
          state,
          phone,
          ...(gstin ? { gstin } : {}),
        },
      });

      if (businessCategory === 'RESTAURANT') {
        await prisma.restaurantConfig.upsert({
          where: { businessId: session.activeBusiness.id },
          update: { subcategory: tradeType },
          create: { businessId: session.activeBusiness.id, subcategory: tradeType },
        });
        const existingStation = await prisma.kitchenStation.findFirst({
          where: { businessId: session.activeBusiness.id },
        });
        if (!existingStation) {
          await prisma.kitchenStation.create({
            data: { businessId: session.activeBusiness.id, name: 'Main Kitchen', isDefault: true },
          });
        }
        const existingFloor = await prisma.restaurantFloor.findFirst({
          where: { businessId: session.activeBusiness.id },
        });
        if (!existingFloor) {
          await prisma.restaurantFloor.create({
            data: { businessId: session.activeBusiness.id, name: 'Main Dining' },
          });
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save profile';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
