import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';
import { RawMaterialMovementType } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId');

    const [materials, movements, suppliers, recipes] = await Promise.all([
      prisma.rawMaterial.findMany({
        where: { businessId: business.id, isActive: true },
        include: {
          supplier: true,
          branchStocks: branchId && branchId !== 'ALL' ? { where: { branchId } } : true,
        },
        orderBy: { name: 'asc' },
      }),
      prisma.rawMaterialMovement.findMany({
        where: {
          businessId: business.id,
          ...(branchId && branchId !== 'ALL' ? { branchId } : {}),
        },
        include: { rawMaterial: true },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.supplier.findMany({
        where: { businessId: business.id },
        orderBy: { name: 'asc' },
      }),
      prisma.menuRecipeItem.findMany({
        where: { businessId: business.id },
        include: {
          menuItem: { select: { id: true, name: true, sellingPrice: true } },
          rawMaterial: { select: { id: true, name: true, baseUnit: true, costPerBaseUnit: true } },
        },
      }),
    ]);

    return NextResponse.json({ success: true, materials, movements, suppliers, recipes });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to load raw materials' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { business, session } = await requireRestaurantAccess(undefined, [
      'BUSINESS_OWNER',
      'OWNER',
      'MANAGER',
      'INVENTORY_MANAGER',
    ]);
    const body = await req.json();

    // 1. Save / Replace Recipe for a Menu Item
    if (body.action === 'SAVE_RECIPE') {
      const { menuItemId, variantName, ingredients } = body as {
        menuItemId: string;
        variantName?: string | null;
        ingredients: Array<{ rawMaterialId: string; quantityRequired: number; unit?: string }>;
      };

      if (!menuItemId) {
        return NextResponse.json({ success: false, error: 'menuItemId required' }, { status: 400 });
      }

      const result = await prisma.$transaction(async (tx) => {
        await tx.menuRecipeItem.deleteMany({
          where: {
            businessId: business.id,
            menuItemId,
            variantName: variantName || null,
          },
        });

        let totalRecipeCost = 0;
        for (const ing of ingredients) {
          const mat = await tx.rawMaterial.findFirst({
            where: { id: ing.rawMaterialId, businessId: business.id },
          });
          if (!mat) continue;
          const qty = Math.max(0, Number(ing.quantityRequired) || 0);
          if (qty <= 0) continue;

          await tx.menuRecipeItem.create({
            data: {
              businessId: business.id,
              menuItemId,
              variantName: variantName || null,
              rawMaterialId: mat.id,
              quantityRequired: qty,
              unit: ing.unit || mat.baseUnit,
            },
          });

          totalRecipeCost += qty * (mat.costPerBaseUnit || 0);
        }

        if (!variantName) {
          await tx.menuItem.updateMany({
            where: { id: menuItemId, businessId: business.id },
            data: { costPrice: Math.round(totalRecipeCost * 100) / 100 },
          });
        }

        return { totalRecipeCost: Math.round(totalRecipeCost * 100) / 100 };
      });

      return NextResponse.json({ success: true, ...result });
    }

    // 2. Stock Adjustment / Wastage / Purchase / Branch Transfer
    if (body.action === 'ADJUST_STOCK') {
      const { rawMaterialId, type, quantityDisplay, reason, branchId, toBranchId } = body;
      const mat = await prisma.rawMaterial.findFirst({
        where: { id: rawMaterialId, businessId: business.id },
      });
      if (!mat) {
        return NextResponse.json({ success: false, error: 'Raw material not found' }, { status: 404 });
      }

      const qtyInBase = Number(quantityDisplay) * (mat.conversionFactor || 1);
      const movementType = (type || 'ADJUSTMENT') as RawMaterialMovementType;

      await prisma.$transaction(async (tx) => {
        if (movementType === RawMaterialMovementType.BRANCH_TRANSFER_OUT && branchId && toBranchId) {
          const src = await tx.rawMaterialBranchStock.findUnique({
            where: { branchId_rawMaterialId: { branchId, rawMaterialId: mat.id } },
          });
          const srcPrev = src?.currentStock ?? mat.currentStock;
          const absQty = Math.abs(qtyInBase);

          await tx.rawMaterialBranchStock.upsert({
            where: { branchId_rawMaterialId: { branchId, rawMaterialId: mat.id } },
            update: { currentStock: Math.max(0, srcPrev - absQty) },
            create: { businessId: business.id, branchId, rawMaterialId: mat.id, currentStock: Math.max(0, srcPrev - absQty) },
          });

          const dst = await tx.rawMaterialBranchStock.findUnique({
            where: { branchId_rawMaterialId: { branchId: toBranchId, rawMaterialId: mat.id } },
          });
          const dstPrev = dst?.currentStock ?? 0;

          await tx.rawMaterialBranchStock.upsert({
            where: { branchId_rawMaterialId: { branchId: toBranchId, rawMaterialId: mat.id } },
            update: { currentStock: dstPrev + absQty },
            create: { businessId: business.id, branchId: toBranchId, rawMaterialId: mat.id, currentStock: dstPrev + absQty },
          });

          await tx.rawMaterialMovement.create({
            data: {
              businessId: business.id,
              branchId,
              rawMaterialId: mat.id,
              type: RawMaterialMovementType.BRANCH_TRANSFER_OUT,
              quantity: -absQty,
              previousStock: srcPrev,
              newStock: Math.max(0, srcPrev - absQty),
              reason: reason || 'Branch stock transfer',
              actorName: session.user.name,
            },
          });
          await tx.rawMaterialMovement.create({
            data: {
              businessId: business.id,
              branchId: toBranchId,
              rawMaterialId: mat.id,
              type: RawMaterialMovementType.BRANCH_TRANSFER_IN,
              quantity: absQty,
              previousStock: dstPrev,
              newStock: dstPrev + absQty,
              reason: reason || 'Branch stock transfer received',
              actorName: session.user.name,
            },
          });
          return;
        }

        const signedDelta =
          movementType === RawMaterialMovementType.WASTAGE ? -Math.abs(qtyInBase) : qtyInBase;
        const previousStock = mat.currentStock;
        const newStock = Math.max(0, previousStock + signedDelta);

        await tx.rawMaterial.update({
          where: { id: mat.id },
          data: { currentStock: newStock },
        });

        await tx.rawMaterialMovement.create({
          data: {
            businessId: business.id,
            branchId: branchId || business.activeBranchId || null,
            rawMaterialId: mat.id,
            type: movementType,
            quantity: signedDelta,
            previousStock,
            newStock,
            reason: reason || movementType,
            actorName: session.user.name,
          },
        });
      });

      return NextResponse.json({ success: true });
    }

    // 3. Create New Raw Material
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ success: false, error: 'Material name is required' }, { status: 400 });
    }

    const factor = Math.max(1, Number(body.conversionFactor) || 1000);
    const openingBase = Math.max(0, (Number(body.openingStockDisplay) || 0) * factor);
    const alertBase = Math.max(0, (Number(body.lowStockAlertDisplay) || 1) * factor);
    const costPerDisplayUnit = Math.max(0, Number(body.costPerDisplayUnit) || 0);

    const material = await prisma.$transaction(async (tx) => {
      const created = await tx.rawMaterial.create({
        data: {
          businessId: business.id,
          name,
          sku: body.sku || null,
          category: body.category || 'General',
          baseUnit: body.baseUnit || 'g',
          displayUnit: body.displayUnit || 'kg',
          conversionFactor: factor,
          currentStock: openingBase,
          lowStockAlert: alertBase,
          costPerBaseUnit: costPerDisplayUnit / factor,
          expiryDate: body.expiryDate ? new Date(body.expiryDate) : null,
          supplierId: body.supplierId || null,
        },
      });

      if (openingBase > 0) {
        await tx.rawMaterialMovement.create({
          data: {
            businessId: business.id,
            branchId: business.activeBranchId || null,
            rawMaterialId: created.id,
            type: RawMaterialMovementType.OPENING,
            quantity: openingBase,
            previousStock: 0,
            newStock: openingBase,
            reason: 'Opening stock',
            actorName: session.user.name,
          },
        });
      }

      return created;
    });

    return NextResponse.json({ success: true, material }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to process raw material action' }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess(undefined, [
      'BUSINESS_OWNER',
      'OWNER',
      'MANAGER',
      'INVENTORY_MANAGER',
    ]);
    const body = await req.json();

    if (!body.id) {
      return NextResponse.json({ success: false, error: 'Raw material ID is required' }, { status: 400 });
    }

    const existing = await prisma.rawMaterial.findFirst({
      where: { id: body.id, businessId: business.id, isActive: true },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Raw material not found' }, { status: 404 });
    }

    const factor = Math.max(1, Number(body.conversionFactor ?? existing.conversionFactor) || 1000);
    const lowAlertBase =
      body.lowStockAlertDisplay !== undefined
        ? Math.max(0, Number(body.lowStockAlertDisplay) * factor)
        : existing.lowStockAlert;
    const costPerBase =
      body.costPerDisplayUnit !== undefined
        ? Math.max(0, Number(body.costPerDisplayUnit)) / factor
        : existing.costPerBaseUnit;

    const updated = await prisma.rawMaterial.update({
      where: { id: existing.id },
      data: {
        name: body.name ? String(body.name).trim() : existing.name,
        sku: body.sku !== undefined ? body.sku || null : existing.sku,
        category: body.category !== undefined ? body.category || 'General' : existing.category,
        baseUnit: body.baseUnit || existing.baseUnit,
        displayUnit: body.displayUnit || existing.displayUnit,
        conversionFactor: factor,
        lowStockAlert: lowAlertBase,
        costPerBaseUnit: costPerBase,
        expiryDate:
          body.expiryDate !== undefined
            ? body.expiryDate
              ? new Date(body.expiryDate)
              : null
            : existing.expiryDate,
        supplierId: body.supplierId !== undefined ? body.supplierId || null : existing.supplierId,
      },
    });

    return NextResponse.json({ success: true, material: updated });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to update raw material' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess(undefined, [
      'BUSINESS_OWNER',
      'OWNER',
      'MANAGER',
      'INVENTORY_MANAGER',
    ]);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const entity = searchParams.get('entity');

    if (!id) {
      return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
    }

    if (entity === 'RECIPE') {
      await prisma.menuRecipeItem.deleteMany({
        where: { menuItemId: id, businessId: business.id },
      });
      await prisma.menuItem.updateMany({
        where: { id, businessId: business.id },
        data: { costPrice: 0 },
      });
      return NextResponse.json({ success: true });
    }

    if (entity === 'RECIPE_ITEM') {
      await prisma.menuRecipeItem.deleteMany({
        where: { id, businessId: business.id },
      });
      return NextResponse.json({ success: true });
    }

    await prisma.rawMaterial.updateMany({
      where: { id, businessId: business.id },
      data: { isActive: false },
    });
    await prisma.menuRecipeItem.deleteMany({
      where: { rawMaterialId: id, businessId: business.id },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to remove item' }, { status: 400 });
  }
}
