export const RESTAURANT_SUBCATEGORIES = [
  'Restaurant',
  'Cafe',
  'Fast Food Outlet',
  'Cloud Kitchen',
  'Bakery',
  'Food Court',
  'Sweet Shop',
  'Hotel Restaurant',
] as const;

export type RestaurantSubcategory = (typeof RESTAURANT_SUBCATEGORIES)[number];

export const GENERAL_TRADE_TYPES = [
  'Retail & Wholesale',
  'Electronics & Hardware',
  'Garments & Apparel',
  'FMCG & Kirana',
  'Pharmacy & Healthcare',
  'Automobile & Spare Parts',
  'Building Materials & Steel',
  'Services & Consulting',
] as const;

export const ALL_TRADE_TYPES = [
  ...GENERAL_TRADE_TYPES,
  ...RESTAURANT_SUBCATEGORIES,
] as const;

export type BusinessCategoryType = 'RESTAURANT' | 'GENERAL';

export interface BusinessLike {
  businessCategory?: string | null;
  tradeType?: string | null;
  subscription?: {
    plan?: string | null;
    status?: string | null;
  } | null;
}

export interface RestaurantPlatformControl {
  restaurantModuleEnabled: boolean;
  enabledSubcategories: string[];
  enabledPlans: string[]; // e.g., ['FREE_TRIAL', 'STARTER', 'GROWTH_PRO', 'ENTERPRISE']
}

export const DEFAULT_RESTAURANT_PLATFORM_CONTROL: RestaurantPlatformControl = {
  restaurantModuleEnabled: true,
  enabledSubcategories: [...RESTAURANT_SUBCATEGORIES],
  enabledPlans: ['FREE_TRIAL', 'STARTER', 'GROWTH', 'GROWTH_PRO', 'SCALE', 'ENTERPRISE'],
};

export interface ModuleConfig {
  category: BusinessCategoryType;
  isRestaurant: boolean;
  subcategory: string | null;
  modules: {
    // Core General PakkaChittha
    standardDashboard: boolean;
    invoices: boolean;
    quotations: boolean;
    customers: boolean;
    inventory: boolean;
    purchases: boolean;
    suppliers: boolean;
    expenses: boolean;
    reports: boolean;
    whatsapp: boolean;
    accountantErp: boolean;
    // Restaurant-specific modules (strictly false when category !== 'RESTAURANT')
    restaurantDashboard: boolean;
    restaurantPos: boolean;
    restaurantTables: boolean;
    restaurantMenu: boolean;
    restaurantKds: boolean;
    restaurantBilling: boolean;
    restaurantRecipes: boolean;
    restaurantReservations: boolean;
    restaurantQrOrdering: boolean;
    restaurantReports: boolean;
    restaurantStaffRoles: boolean;
  };
}

/**
 * Checks whether a tradeType string belongs to any Restaurant subcategory.
 */
export function isRestaurantTradeType(tradeType?: string | null): boolean {
  if (!tradeType) return false;
  const normalized = tradeType.trim().toLowerCase();
  if (normalized === 'restaurant' || normalized === 'food & beverage' || normalized === 'f&b') {
    return true;
  }
  return RESTAURANT_SUBCATEGORIES.some((sub) => sub.toLowerCase() === normalized);
}

/**
 * Resolves the authoritative business category ('RESTAURANT' | 'GENERAL').
 */
export function resolveBusinessCategory(business?: BusinessLike | null): BusinessCategoryType {
  if (!business) return 'GENERAL';
  if (business.businessCategory === 'RESTAURANT') return 'RESTAURANT';
  if (isRestaurantTradeType(business.tradeType)) return 'RESTAURANT';
  return 'GENERAL';
}

/**
 * Convenience helper to check if a business is a Restaurant.
 */
export function isRestaurantBusiness(business?: BusinessLike | null): boolean {
  return resolveBusinessCategory(business) === 'RESTAURANT';
}

/**
 * Centralized Feature/Module Activation Matrix.
 * Evaluates businessCategory + tradeType + Super Admin platform controls + subscription plan.
 */
export function getModuleConfig(
  business?: BusinessLike | null,
  platformControl: RestaurantPlatformControl = DEFAULT_RESTAURANT_PLATFORM_CONTROL
): ModuleConfig {
  const category = resolveBusinessCategory(business);
  const plan = (business?.subscription?.plan || 'FREE_TRIAL').toUpperCase();
  const isFreeKhata = plan === 'FREE_KHATA';

  const subcategoryAllowed =
    !business?.tradeType ||
    !isRestaurantTradeType(business.tradeType) ||
    platformControl.enabledSubcategories.some(
      (s) => s.toLowerCase() === business.tradeType?.trim().toLowerCase()
    );

  const planAllowed =
    platformControl.enabledPlans.length === 0 ||
    platformControl.enabledPlans.some((p) => p.toUpperCase() === plan);

  const isRestaurant =
    category === 'RESTAURANT' &&
    !isFreeKhata &&
    platformControl.restaurantModuleEnabled &&
    subcategoryAllowed &&
    planAllowed;

  return {
    category: isRestaurant ? 'RESTAURANT' : 'GENERAL',
    isRestaurant,
    subcategory: isRestaurant ? (business?.tradeType || 'Restaurant') : null,
    modules: {
      standardDashboard: !isRestaurant,
      invoices: true,
      quotations: !isRestaurant,
      customers: true,
      inventory: !isRestaurant, // Standard product inventory for non-restaurant; Restaurant uses Menu + Raw Materials
      purchases: true,
      suppliers: true,
      expenses: true,
      reports: true,
      whatsapp: true,
      accountantErp: true,

      restaurantDashboard: isRestaurant,
      restaurantPos: isRestaurant,
      restaurantTables: isRestaurant,
      restaurantMenu: isRestaurant,
      restaurantKds: isRestaurant,
      restaurantBilling: isRestaurant,
      restaurantRecipes: isRestaurant,
      restaurantReservations: isRestaurant,
      restaurantQrOrdering: isRestaurant,
      restaurantReports: isRestaurant,
      restaurantStaffRoles: isRestaurant,
    },
  };
}
