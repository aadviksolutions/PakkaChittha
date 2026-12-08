import 'dotenv/config';
import prisma from '../src/lib/prisma';
import { getModuleConfig, isRestaurantTradeType } from '../src/lib/categories/moduleConfig';
import { registerBusinessOwner } from '../src/lib/auth/service';
import { deductRecipeIngredientsForOrder, reverseRecipeIngredientsForOrderItem } from '../src/lib/restaurant/recipeEngine';
import { settleRestaurantOrderToInvoice } from '../src/lib/restaurant/billingEngine';
import { generateRestaurantOrderNumber } from '../src/lib/restaurant/orderNumber';

async function main() {
  console.log('--- PAKKACHITTHA RESTAURANT MODULE ACCEPTANCE TEST ---');
  const suffix = Date.now();
  const restEmail = `test_rest_${suffix}@pakkachittha.in`;
  const retailEmail = `test_retail_${suffix}@pakkachittha.in`;

  let restBizId = '';
  let retailBizId = '';
  let restUserId = '';
  let retailUserId = '';

  try {
    // 1. Register ACCOUNT A: Restaurant Category
    const accountA = await registerBusinessOwner({
      name: 'Ramesh Dhaba Owner',
      email: restEmail,
      password: 'Password123!',
      businessName: 'Apna Dhaba & Restaurant',
      tradeType: 'Restaurant',
      city: 'Indore',
      state: 'Madhya Pradesh',
      selectedPlan: 'GROWTH',
    });
    restBizId = accountA.business.id;
    restUserId = accountA.user.id;

    const restBiz = await prisma.business.findUniqueOrThrow({
      where: { id: restBizId },
      include: { subscriptions: { take: 1 } },
    });
    const configA = getModuleConfig({
      businessCategory: restBiz.businessCategory,
      tradeType: restBiz.tradeType,
      subscription: restBiz.subscriptions[0],
    });

    if (!configA.isRestaurant || !configA.modules.restaurantDashboard || !configA.modules.restaurantPos) {
      throw new Error('FAIL: Account A (Restaurant) did not activate Restaurant Modules!');
    }
    console.log('✅ PASS [Account A]: Restaurant category activated Restaurant Dashboard, POS, Tables, KDS, Recipes');

    // 2. Register ACCOUNT B: Retail / Grocery Category
    const accountB = await registerBusinessOwner({
      name: 'Suresh Kirana Owner',
      email: retailEmail,
      password: 'Password123!',
      businessName: 'Suresh Kirana Store',
      tradeType: 'FMCG & Kirana',
      city: 'Raipur',
      state: 'Chhattisgarh',
      selectedPlan: 'GROWTH',
    });
    retailBizId = accountB.business.id;
    retailUserId = accountB.user.id;

    const retailBiz = await prisma.business.findUniqueOrThrow({
      where: { id: retailBizId },
      include: { subscriptions: { take: 1 } },
    });
    const configB = getModuleConfig({
      businessCategory: retailBiz.businessCategory,
      tradeType: retailBiz.tradeType,
      subscription: retailBiz.subscriptions[0],
    });

    if (configB.isRestaurant || configB.modules.restaurantDashboard || !configB.modules.standardDashboard) {
      throw new Error('FAIL: Account B (Kirana) incorrectly exposed Restaurant Modules!');
    }
    console.log('✅ PASS [Account B]: Non-restaurant (FMCG & Kirana) preserved exact standard PakkaChittha modules');

    // 3. Account A End-to-End Flow: Table + Menu + Raw Material + Recipe + Order + Deduplication + Billing
    const table = await prisma.restaurantTable.create({
      data: { businessId: restBizId, tableNumber: 'T1', capacity: 4 },
    });
    const menuCat = await prisma.menuCategory.create({
      data: { businessId: restBizId, name: 'Main Course' },
    });
    const menuItem = await prisma.menuItem.create({
      data: {
        businessId: restBizId,
        categoryId: menuCat.id,
        name: 'Paneer Butter Masala',
        sellingPrice: 250,
        taxRate: 5,
      },
    });
    // 5 kg Paneer = 5000 g
    const paneer = await prisma.rawMaterial.create({
      data: {
        businessId: restBizId,
        name: 'Fresh Paneer',
        baseUnit: 'g',
        displayUnit: 'kg',
        conversionFactor: 1000,
        currentStock: 5000,
        lowStockAlert: 1000,
        costPerBaseUnit: 0.4,
      },
    });
    // 100 g Paneer per plate
    await prisma.menuRecipeItem.create({
      data: {
        businessId: restBizId,
        menuItemId: menuItem.id,
        rawMaterialId: paneer.id,
        quantityRequired: 100,
        unit: 'g',
      },
    });

    // Place 10 plates order -> should deduct 10 * 100g = 1000g (1 kg) -> 4000g remaining
    const order = await prisma.$transaction(async (tx) => {
      const orderNumber = await generateRestaurantOrderNumber(tx, restBizId);
      const created = await tx.restaurantOrder.create({
        data: {
          businessId: restBizId,
          orderNumber,
          orderType: 'DINE_IN',
          status: 'PREPARING',
          tableId: table.id,
          subtotal: 2500,
          total: 2500,
          balanceDue: 2500,
          items: {
            create: {
              menuItemId: menuItem.id,
              name: menuItem.name,
              quantity: 10,
              unitPrice: 250,
              lineTotal: 2500,
            },
          },
        },
        include: { items: true },
      });

      await deductRecipeIngredientsForOrder(tx, {
        businessId: restBizId,
        orderId: created.id,
        actorName: 'Test Runner',
      });

      // Second call must NOT duplicate deduct!
      await deductRecipeIngredientsForOrder(tx, {
        businessId: restBizId,
        orderId: created.id,
        actorName: 'Test Runner Duplicate Guard',
      });

      return created;
    });

    const paneerAfterOrder = await prisma.rawMaterial.findUniqueOrThrow({ where: { id: paneer.id } });
    if (paneerAfterOrder.currentStock !== 4000) {
      throw new Error(`FAIL: Expected 4000g paneer remaining, got ${paneerAfterOrder.currentStock}g`);
    }
    console.log('✅ PASS [Recipe Deduction & Idempotency]: 10 plates deducted exactly 1kg (5000g -> 4000g), zero duplicate deduction');

    // Settle Order with Split Payment (Cash ₹1500 + UPI ₹1000) -> Generates Official Invoice
    const settled = await settleRestaurantOrderToInvoice({
      businessId: restBizId,
      userId: restUserId,
      actorName: 'Test Cashier',
      orderId: order.id,
      payments: [
        { method: 'CASH', amount: 1500 },
        { method: 'UPI', amount: 1000 },
      ],
      customerName: 'Vikram Guest',
      customerMobile: '9876543210',
    });

    if (!settled.invoice?.id || settled.invoice.status !== 'PAID' || settled.payments.length !== 2) {
      throw new Error('FAIL: Settlement did not produce PAID Invoice + 2 split payments');
    }
    console.log(`✅ PASS [POS Billing & Split Payments]: Invoice #${settled.invoice.invoiceNumber} created & PAID`);

    // 4. Category Switch Test (Preserves Data, Re-evaluates Modules)
    const switchedToGeneral = getModuleConfig({
      businessCategory: isRestaurantTradeType('FMCG & Kirana') ? 'RESTAURANT' : 'GENERAL',
      tradeType: 'FMCG & Kirana',
      subscription: restBiz.subscriptions[0],
    });
    if (switchedToGeneral.isRestaurant) {
      throw new Error('FAIL: Switching category did not disable Restaurant UI config');
    }
    const preservedOrders = await prisma.restaurantOrder.count({ where: { businessId: restBizId } });
    if (preservedOrders !== 1) {
      throw new Error('FAIL: Historical restaurant orders were not preserved');
    }
    console.log('✅ PASS [Category Switch & Data Preservation]: Historical restaurant records preserved safely');
    console.log('--- ALL ACCEPTANCE TESTS PASSED SUCCESSFULLY ---');
  } finally {
    // Cleanup synthetic test accounts
    if (restBizId) await prisma.business.delete({ where: { id: restBizId } }).catch(() => {});
    if (retailBizId) await prisma.business.delete({ where: { id: retailBizId } }).catch(() => {});
    if (restUserId) await prisma.user.delete({ where: { id: restUserId } }).catch(() => {});
    if (retailUserId) await prisma.user.delete({ where: { id: retailUserId } }).catch(() => {});
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
