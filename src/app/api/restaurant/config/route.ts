import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';

export async function GET() {
  try {
    const { business } = await requireRestaurantAccess();

    let config = await prisma.restaurantConfig.findUnique({
      where: { businessId: business.id },
    });

    if (!config) {
      config = await prisma.restaurantConfig.create({
        data: {
          businessId: business.id,
          subcategory: business.tradeType || 'Restaurant',
        },
      });
    }

    let stations = await prisma.kitchenStation.findMany({
      where: { businessId: business.id, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });

    if (stations.length === 0) {
      const def = await prisma.kitchenStation.create({
        data: {
          businessId: business.id,
          name: 'Main Kitchen',
          isDefault: true,
        },
      });
      stations = [def];
    }

    return NextResponse.json({ success: true, config, stations });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to load restaurant settings' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess(undefined, ['BUSINESS_OWNER', 'OWNER', 'MANAGER']);
    const body = await req.json();

    if (body.stationAction === 'CREATE' && body.stationName) {
      const station = await prisma.kitchenStation.create({
        data: {
          businessId: business.id,
          branchId: body.branchId || business.activeBranchId || null,
          name: String(body.stationName).trim(),
          printerName: body.printerName ? String(body.printerName).trim() : null,
          isDefault: Boolean(body.isDefault),
        },
      });
      return NextResponse.json({ success: true, station });
    }

    if (body.stationAction === 'DELETE' && body.stationId) {
      await prisma.kitchenStation.updateMany({
        where: { id: body.stationId, businessId: business.id },
        data: { isActive: false },
      });
      return NextResponse.json({ success: true });
    }

    const updated = await prisma.restaurantConfig.upsert({
      where: { businessId: business.id },
      update: {
        subcategory: body.subcategory !== undefined ? String(body.subcategory) : undefined,
        enableGst: typeof body.enableGst === 'boolean' ? body.enableGst : undefined,
        defaultGstRate: body.defaultGstRate !== undefined ? Number(body.defaultGstRate) : undefined,
        isTaxInclusive: typeof body.isTaxInclusive === 'boolean' ? body.isTaxInclusive : undefined,
        enableServiceCharge:
          typeof body.enableServiceCharge === 'boolean' ? body.enableServiceCharge : undefined,
        serviceChargePercent:
          body.serviceChargePercent !== undefined ? Number(body.serviceChargePercent) : undefined,
        enablePackagingCharge:
          typeof body.enablePackagingCharge === 'boolean' ? body.enablePackagingCharge : undefined,
        defaultPackagingCharge:
          body.defaultPackagingCharge !== undefined ? Number(body.defaultPackagingCharge) : undefined,
        qrOrderingEnabled:
          typeof body.qrOrderingEnabled === 'boolean' ? body.qrOrderingEnabled : undefined,
        qrRequireLogin: typeof body.qrRequireLogin === 'boolean' ? body.qrRequireLogin : undefined,
        qrPaymentMode: body.qrPaymentMode ? String(body.qrPaymentMode) : undefined,
        qrMenuVisible: typeof body.qrMenuVisible === 'boolean' ? body.qrMenuVisible : undefined,
        autoPrintKot: typeof body.autoPrintKot === 'boolean' ? body.autoPrintKot : undefined,
        kotPrefix: body.kotPrefix ? String(body.kotPrefix).trim().toUpperCase() : undefined,
        orderPrefix: body.orderPrefix ? String(body.orderPrefix).trim().toUpperCase() : undefined,
      },
      create: {
        businessId: business.id,
        subcategory: body.subcategory || business.tradeType || 'Restaurant',
        enableGst: Boolean(body.enableGst),
        defaultGstRate: Number(body.defaultGstRate ?? 5),
        isTaxInclusive: Boolean(body.isTaxInclusive),
        enableServiceCharge: Boolean(body.enableServiceCharge),
        serviceChargePercent: Number(body.serviceChargePercent ?? 5),
        enablePackagingCharge: Boolean(body.enablePackagingCharge),
        defaultPackagingCharge: Number(body.defaultPackagingCharge ?? 0),
        qrOrderingEnabled: body.qrOrderingEnabled !== false,
        qrRequireLogin: Boolean(body.qrRequireLogin),
        qrPaymentMode: body.qrPaymentMode || 'PAY_AFTER_SERVICE',
        qrMenuVisible: body.qrMenuVisible !== false,
        autoPrintKot: Boolean(body.autoPrintKot),
        kotPrefix: body.kotPrefix || 'KOT',
        orderPrefix: body.orderPrefix || 'ORD',
      },
    });

    return NextResponse.json({ success: true, config: updated });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to update restaurant settings' }, { status: 400 });
  }
}
