import type { Prisma } from '@prisma/client';
import { RawMaterialMovementType } from '@prisma/client';

/**
 * Atomically deducts raw material ingredients for all un-deducted, non-cancelled
 * items in a RestaurantOrder.
 * Guarantees idempotency: if `item.inventoryDeducted` is already true, it will
 * never deduct twice even if the order is modified, reopened, or re-saved.
 */
export async function deductRecipeIngredientsForOrder(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string;
    branchId?: string | null;
    orderId: string;
    actorName?: string;
  }
): Promise<{ deductedItemsCount: number; movementsCreated: number }> {
  const { businessId, branchId, orderId, actorName = 'POS System' } = params;

  const pendingItems = await tx.restaurantOrderItem.findMany({
    where: {
      orderId,
      isCancelled: false,
      inventoryDeducted: false,
      menuItemId: { not: null },
    },
    include: {
      menuItem: {
        include: {
          recipeItems: true,
        },
      },
    },
  });

  if (pendingItems.length === 0) {
    return { deductedItemsCount: 0, movementsCreated: 0 };
  }

  let movementsCreated = 0;

  for (const item of pendingItems) {
    if (!item.menuItem) continue;

    // Collect recipe lines for this item (matching variant if specified, else default recipe)
    const allRecipes = item.menuItem.recipeItems || [];
    let matchedRecipes = item.variantName
      ? allRecipes.filter(
          (r) => r.variantName?.toLowerCase() === item.variantName?.toLowerCase()
        )
      : [];

    if (matchedRecipes.length === 0) {
      matchedRecipes = allRecipes.filter((r) => !r.variantName);
    }

    // Also support combo products by resolving child menuItem recipes
    const extraRecipes: Array<{ rawMaterialId: string; quantityRequired: number }> = [];
    if (item.menuItem.isCombo && Array.isArray(item.menuItem.comboItems)) {
      for (const comboChild of item.menuItem.comboItems as Array<{
        menuItemId?: string;
        qty?: number;
      }>) {
        if (!comboChild.menuItemId) continue;
        const childRecipes = await tx.menuRecipeItem.findMany({
          where: {
            businessId,
            menuItemId: comboChild.menuItemId,
            variantName: null,
          },
        });
        const childMult = Number(comboChild.qty) || 1;
        for (const cr of childRecipes) {
          extraRecipes.push({
            rawMaterialId: cr.rawMaterialId,
            quantityRequired: cr.quantityRequired * childMult,
          });
        }
      }
    }

    const totalRecipeLines = [
      ...matchedRecipes.map((r) => ({
        rawMaterialId: r.rawMaterialId,
        quantityRequired: r.quantityRequired,
      })),
      ...extraRecipes,
    ];

    for (const recipeLine of totalRecipeLines) {
      const deductQty = Number(recipeLine.quantityRequired) * Number(item.quantity);
      if (deductQty <= 0) continue;

      const rawMat = await tx.rawMaterial.findFirst({
        where: { id: recipeLine.rawMaterialId, businessId },
      });
      if (!rawMat) continue;

      const previousStock = rawMat.currentStock;
      const newStock = Math.max(0, previousStock - deductQty);

      await tx.rawMaterial.update({
        where: { id: rawMat.id },
        data: { currentStock: newStock },
      });

      if (branchId) {
        const branchStock = await tx.rawMaterialBranchStock.findUnique({
          where: { branchId_rawMaterialId: { branchId, rawMaterialId: rawMat.id } },
        });
        if (branchStock) {
          await tx.rawMaterialBranchStock.update({
            where: { id: branchStock.id },
            data: { currentStock: Math.max(0, branchStock.currentStock - deductQty) },
          });
        }
      }

      await tx.rawMaterialMovement.create({
        data: {
          businessId,
          branchId: branchId || null,
          rawMaterialId: rawMat.id,
          type: RawMaterialMovementType.RECIPE_DEDUCTION,
          quantity: -deductQty,
          previousStock,
          newStock,
          sourceOrderId: orderId,
          sourceOrderItemId: item.id,
          reason: `Recipe deduction for ${item.quantity}x ${item.name}${item.variantName ? ` (${item.variantName})` : ''}`,
          actorName,
        },
      });
      movementsCreated++;
    }

    await tx.restaurantOrderItem.update({
      where: { id: item.id },
      data: { inventoryDeducted: true },
    });
  }

  await tx.restaurantOrder.update({
    where: { id: orderId },
    data: { inventoryDeducted: true },
  });

  return { deductedItemsCount: pendingItems.length, movementsCreated };
}

/**
 * Reverses raw material deductions for a cancelled or refunded order item.
 * Prevents duplicate reversals by checking existing RECIPE_REVERSAL records.
 */
export async function reverseRecipeIngredientsForOrderItem(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string;
    branchId?: string | null;
    orderId: string;
    orderItemId: string;
    actorName?: string;
    reason?: string;
  }
): Promise<number> {
  const { businessId, branchId, orderId, orderItemId, actorName = 'POS System', reason } = params;

  const existingReversal = await tx.rawMaterialMovement.findFirst({
    where: {
      businessId,
      sourceOrderItemId: orderItemId,
      type: RawMaterialMovementType.RECIPE_REVERSAL,
    },
  });
  if (existingReversal) {
    return 0;
  }

  const deductions = await tx.rawMaterialMovement.findMany({
    where: {
      businessId,
      sourceOrderItemId: orderItemId,
      type: RawMaterialMovementType.RECIPE_DEDUCTION,
    },
  });

  let reversedCount = 0;

  for (const ded of deductions) {
    const restoreQty = Math.abs(ded.quantity);
    if (restoreQty <= 0) continue;

    const rawMat = await tx.rawMaterial.findFirst({
      where: { id: ded.rawMaterialId, businessId },
    });
    if (!rawMat) continue;

    const previousStock = rawMat.currentStock;
    const newStock = previousStock + restoreQty;

    await tx.rawMaterial.update({
      where: { id: rawMat.id },
      data: { currentStock: newStock },
    });

    if (branchId) {
      const branchStock = await tx.rawMaterialBranchStock.findUnique({
        where: { branchId_rawMaterialId: { branchId, rawMaterialId: rawMat.id } },
      });
      if (branchStock) {
        await tx.rawMaterialBranchStock.update({
          where: { id: branchStock.id },
          data: { currentStock: branchStock.currentStock + restoreQty },
        });
      }
    }

    await tx.rawMaterialMovement.create({
      data: {
        businessId,
        branchId: branchId || null,
        rawMaterialId: rawMat.id,
        type: RawMaterialMovementType.RECIPE_REVERSAL,
        quantity: restoreQty,
        previousStock,
        newStock,
        sourceOrderId: orderId,
        sourceOrderItemId: orderItemId,
        reason: reason || 'Order item cancelled / refunded',
        actorName,
      },
    });
    reversedCount++;
  }

  await tx.restaurantOrderItem.updateMany({
    where: { id: orderItemId },
    data: { inventoryDeducted: false },
  });

  return reversedCount;
}
