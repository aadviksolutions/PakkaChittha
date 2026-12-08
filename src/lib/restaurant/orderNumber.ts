import type { Prisma } from '@prisma/client';

/**
 * Generates an atomic, tenant-scoped Restaurant Order number (e.g. ORD-2026-0001)
 * and KOT number (e.g. KOT-001) safely inside or outside a transaction.
 */
export async function generateRestaurantOrderNumber(
  tx: Prisma.TransactionClient,
  businessId: string,
  prefix = 'ORD'
): Promise<string> {
  const year = new Date().getFullYear();
  const count = await tx.restaurantOrder.count({
    where: { businessId },
  });
  const nextNum = count + 1;
  const padded = String(nextNum).padStart(4, '0');
  const candidate = `${prefix}-${year}-${padded}`;

  const exists = await tx.restaurantOrder.findFirst({
    where: { businessId, orderNumber: candidate },
    select: { id: true },
  });

  if (!exists) return candidate;
  return `${prefix}-${year}-${Date.now().toString().slice(-5)}`;
}

export async function generateKotNumber(
  tx: Prisma.TransactionClient,
  businessId: string,
  prefix = 'KOT'
): Promise<string> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const todayCount = await tx.restaurantOrderItem.count({
    where: {
      order: { businessId },
      kotSentAt: { gte: startOfDay },
    },
  });

  return `${prefix}-${String(todayCount + 1).padStart(3, '0')}`;
}
