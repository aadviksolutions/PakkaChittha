import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRestaurantAccess, AuthError } from '@/lib/auth/guards';
import { DietaryType } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess();
    const { searchParams } = new URL(req.url);
    const categoryId = searchParams.get('categoryId');
    const search = searchParams.get('search')?.trim();

    const itemWhere: any = { businessId: business.id, isActive: true };
    if (categoryId && categoryId !== 'ALL') itemWhere.categoryId = categoryId;
    if (search) {
      itemWhere.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { shortCode: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [categories, items, stations, popularAgg] = await Promise.all([
      prisma.menuCategory.findMany({
        where: { businessId: business.id, isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.menuItem.findMany({
        where: itemWhere,
        include: {
          category: true,
          kitchenStation: true,
          recipeItems: {
            include: { rawMaterial: true },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.kitchenStation.findMany({
        where: { businessId: business.id, isActive: true },
        orderBy: { name: 'asc' },
      }),
      prisma.restaurantOrderItem.groupBy({
        by: ['menuItemId'],
        where: {
          menuItemId: { not: null },
          isCancelled: false,
          order: { businessId: business.id, status: { not: 'CANCELLED' } },
        },
        _sum: { quantity: true },
      }),
    ]);

    const freqMap = new Map<string, number>();
    for (const row of popularAgg) {
      if (row.menuItemId) {
        freqMap.set(row.menuItemId, Number(row._sum.quantity || 0));
      }
    }

    const sortedItems = items
      .map((item) => ({
        ...item,
        orderFrequency: freqMap.get(item.id) || 0,
      }))
      .sort((a, b) => {
        if (b.orderFrequency !== a.orderFrequency) {
          return b.orderFrequency - a.orderFrequency;
        }
        if (a.sortOrder !== b.sortOrder) {
          return a.sortOrder - b.sortOrder;
        }
        return a.name.localeCompare(b.name);
      });

    return NextResponse.json({ success: true, categories, items: sortedItems, stations });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to load menu' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess(undefined, ['BUSINESS_OWNER', 'OWNER', 'MANAGER']);
    const body = await req.json();

    // Bulk Excel/CSV import
    if (body.action === 'BULK_IMPORT' && Array.isArray(body.rows)) {
      let imported = 0;
      for (const row of body.rows) {
        if (!row.name) continue;
        let categoryId: string | null = null;
        if (row.category) {
          const catName = String(row.category).trim();
          let existingCat = await prisma.menuCategory.findFirst({
            where: { businessId: business.id, name: { equals: catName, mode: 'insensitive' }, isActive: true },
          });
          if (!existingCat) {
            existingCat = await prisma.menuCategory.create({
              data: { businessId: business.id, name: catName },
            });
          }
          categoryId = existingCat.id;
        }

        await prisma.menuItem.create({
          data: {
            businessId: business.id,
            categoryId,
            name: String(row.name).trim(),
            shortCode: row.shortCode ? String(row.shortCode).trim() : null,
            description: row.description ? String(row.description).trim() : null,
            dietaryType: (['VEG', 'NON_VEG', 'EGG', 'VEGAN'].includes(String(row.dietaryType).toUpperCase())
              ? String(row.dietaryType).toUpperCase()
              : 'VEG') as DietaryType,
            sellingPrice: Math.max(0, Number(row.sellingPrice) || 0),
            costPrice: Math.max(0, Number(row.costPrice) || 0),
            taxRate: Math.max(0, Number(row.taxRate ?? 5)),
            hsnCode: row.hsnCode ? String(row.hsnCode) : '996331',
          },
        });
        imported++;
      }
      return NextResponse.json({ success: true, imported }, { status: 201 });
    }

    if (body.entity === 'CATEGORY') {
      const category = await prisma.menuCategory.create({
        data: {
          businessId: business.id,
          name: String(body.name || '').trim(),
          description: body.description || null,
          kitchenStationId: body.kitchenStationId || null,
          sortOrder: Number(body.sortOrder || 0),
        },
      });
      return NextResponse.json({ success: true, category }, { status: 201 });
    }

    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ success: false, error: 'Menu item name is required' }, { status: 400 });
    }

    const item = await prisma.menuItem.create({
      data: {
        businessId: business.id,
        categoryId: body.categoryId || null,
        kitchenStationId: body.kitchenStationId || null,
        name,
        shortCode: body.shortCode || null,
        description: body.description || null,
        imageUrl: body.imageUrl || null,
        dietaryType: (body.dietaryType || 'VEG') as DietaryType,
        sellingPrice: Math.max(0, Number(body.sellingPrice) || 0),
        costPrice: Math.max(0, Number(body.costPrice) || 0),
        taxRate: Math.max(0, Number(body.taxRate ?? 5)),
        hsnCode: body.hsnCode || '996331',
        isAvailable: body.isAvailable !== false,
        isOutOfStock: Boolean(body.isOutOfStock),
        isCombo: Boolean(body.isCombo),
        seasonalPrice: body.seasonalPrice ? Number(body.seasonalPrice) : null,
        variants: body.variants || null,
        addons: body.addons || null,
        comboItems: body.comboItems || null,
        specialInstructionsAllowed: body.specialInstructionsAllowed !== false,
      },
      include: { category: true, kitchenStation: true },
    });

    return NextResponse.json({ success: true, item }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to create menu item' }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { business } = await requireRestaurantAccess(undefined, ['BUSINESS_OWNER', 'OWNER', 'MANAGER', 'OPERATOR']);
    const body = await req.json();

    if (!body.id) {
      return NextResponse.json({ success: false, error: 'ID required' }, { status: 400 });
    }

    if (body.entity === 'CATEGORY') {
      await prisma.menuCategory.updateMany({
        where: { id: body.id, businessId: business.id },
        data: {
          name: body.name ? String(body.name).trim() : undefined,
          description: body.description !== undefined ? body.description : undefined,
          kitchenStationId: body.kitchenStationId !== undefined ? body.kitchenStationId : undefined,
        },
      });
      return NextResponse.json({ success: true });
    }

    await prisma.menuItem.updateMany({
      where: { id: body.id, businessId: business.id },
      data: {
        categoryId: body.categoryId !== undefined ? body.categoryId : undefined,
        kitchenStationId: body.kitchenStationId !== undefined ? body.kitchenStationId : undefined,
        name: body.name ? String(body.name).trim() : undefined,
        shortCode: body.shortCode !== undefined ? body.shortCode : undefined,
        description: body.description !== undefined ? body.description : undefined,
        imageUrl: body.imageUrl !== undefined ? body.imageUrl : undefined,
        dietaryType: body.dietaryType ? (body.dietaryType as DietaryType) : undefined,
        sellingPrice: body.sellingPrice !== undefined ? Number(body.sellingPrice) : undefined,
        costPrice: body.costPrice !== undefined ? Number(body.costPrice) : undefined,
        taxRate: body.taxRate !== undefined ? Number(body.taxRate) : undefined,
        hsnCode: body.hsnCode !== undefined ? body.hsnCode : undefined,
        isAvailable: typeof body.isAvailable === 'boolean' ? body.isAvailable : undefined,
        isOutOfStock: typeof body.isOutOfStock === 'boolean' ? body.isOutOfStock : undefined,
        isCombo: typeof body.isCombo === 'boolean' ? body.isCombo : undefined,
        seasonalPrice: body.seasonalPrice !== undefined ? (body.seasonalPrice ? Number(body.seasonalPrice) : null) : undefined,
        variants: body.variants !== undefined ? body.variants : undefined,
        addons: body.addons !== undefined ? body.addons : undefined,
        comboItems: body.comboItems !== undefined ? body.comboItems : undefined,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ success: false, error: 'Failed to update menu item' }, { status: 400 });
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

    if (entity === 'CATEGORY') {
      await prisma.menuCategory.updateMany({
        where: { id, businessId: business.id },
        data: { isActive: false },
      });
    } else {
      await prisma.menuItem.updateMany({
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
