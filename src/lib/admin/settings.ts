import prisma from '@/lib/prisma';
import { CurrentAuthSession } from '@/lib/auth/session';
import { recordAdminAudit } from './audit';

export interface PlatformConfig {
  platformName: string;
  supportEmail: string;
  supportPhone: string;
  defaultTrialDays: number;
  gracePeriodDays: number;
  maintenanceMode: boolean;
  allowPublicRegistration: boolean;
  razorpayKeyIdStatus: string;
  razorpayKeySecretStatus: string;
  whatsappGatewayStatus: string;
  googleClientIdStatus: string;
  googleClientSecretStatus: string;
  googleRedirectUri: string;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  platformName: 'Pakka Chittha Cloud Platform',
  supportEmail: 'support@pakkachittha.in',
  supportPhone: '+91 98765 43210',
  defaultTrialDays: 7,
  gracePeriodDays: 3,
  maintenanceMode: false,
  allowPublicRegistration: true,
  razorpayKeyIdStatus: 'CONFIGURED',
  razorpayKeySecretStatus: 'SECURED',
  whatsappGatewayStatus: 'READY',
  googleClientIdStatus: 'CHECKING',
  googleClientSecretStatus: 'CHECKING',
  googleRedirectUri: 'https://www.pakkachittha.com/api/auth/callback/google',
};

/**
 * Retrieves all platform settings from PostgreSQL, falling back to defaults if not seeded.
 */
export async function getPlatformSettings(): Promise<PlatformConfig> {
  try {
    const records = await (prisma as any).platformSetting.findMany();
    const config: Record<string, any> = { ...DEFAULT_PLATFORM_CONFIG };

    for (const r of records) {
      if (r.key === 'maintenanceMode' || r.key === 'allowPublicRegistration') {
        config[r.key] = r.value === 'true';
      } else if (r.key === 'defaultTrialDays' || r.key === 'gracePeriodDays') {
        config[r.key] = parseInt(r.value, 10) || DEFAULT_PLATFORM_CONFIG[r.key as keyof PlatformConfig];
      } else {
        config[r.key] = r.value;
      }
    }

    const hasEnvClientId = Boolean(
      process.env.GOOGLE_CLIENT_ID ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      process.env.GOOGLE_OAUTH_CLIENT_ID
    );
    const hasEnvClientSecret = Boolean(
      process.env.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_OAUTH_CLIENT_SECRET
    );
    const hasDbClientId = records.some(
      (r: any) =>
        (r.key === 'googleClientId' || r.key === 'GOOGLE_CLIENT_ID') &&
        Boolean(r.value?.trim())
    );
    const hasDbClientSecret = records.some(
      (r: any) =>
        (r.key === 'googleClientSecret' || r.key === 'GOOGLE_CLIENT_SECRET') &&
        Boolean(r.value?.trim())
    );

    config.googleClientIdStatus = hasEnvClientId
      ? 'CONFIGURED (ENV)'
      : hasDbClientId
      ? 'CONFIGURED (DB)'
      : 'NOT_CONFIGURED';

    config.googleClientSecretStatus = hasEnvClientSecret
      ? 'CONFIGURED (ENV)'
      : hasDbClientSecret
      ? 'CONFIGURED (DB)'
      : 'NOT_CONFIGURED';

    config.googleRedirectUri =
      process.env.GOOGLE_REDIRECT_URI?.trim() ||
      'https://www.pakkachittha.com/api/auth/callback/google';

    return config as PlatformConfig;
  } catch (error) {
    console.warn('Could not read platform settings from DB, using defaults:', error);
    return DEFAULT_PLATFORM_CONFIG;
  }
}

/**
 * Updates a specific platform setting and records an audit log.
 */
export async function updatePlatformSetting(
  adminSession: CurrentAuthSession,
  key: string,
  value: string,
  category = 'GENERAL',
  reason?: string
): Promise<void> {
  const existing = await (prisma as any).platformSetting.findUnique({
    where: { key },
  });

  const previousValue = existing ? existing.value : null;

  await (prisma as any).platformSetting.upsert({
    where: { key },
    update: {
      value,
      category,
      updatedBy: adminSession.user.email,
    },
    create: {
      key,
      value,
      category,
      updatedBy: adminSession.user.email,
    },
  });

  await recordAdminAudit(adminSession, {
    action: 'SETTINGS_UPDATE',
    targetType: 'SETTING',
    targetId: key,
    targetName: key,
    reason: reason || `Updated ${key}`,
    metadata: {
      previousValue,
      newValue: value,
      category,
    },
  });
}

import {
  DEFAULT_RESTAURANT_PLATFORM_CONTROL,
  RestaurantPlatformControl,
} from '@/lib/categories/moduleConfig';

export async function getRestaurantPlatformControl(): Promise<RestaurantPlatformControl> {
  try {
    const records = await (prisma as any).platformSetting.findMany({
      where: {
        key: {
          in: [
            'restaurantModuleEnabled',
            'restaurantEnabledSubcategories',
            'restaurantEnabledPlans',
          ],
        },
      },
    });
    const result: RestaurantPlatformControl = {
      restaurantModuleEnabled: DEFAULT_RESTAURANT_PLATFORM_CONTROL.restaurantModuleEnabled,
      enabledSubcategories: [...DEFAULT_RESTAURANT_PLATFORM_CONTROL.enabledSubcategories],
      enabledPlans: [...DEFAULT_RESTAURANT_PLATFORM_CONTROL.enabledPlans],
    };

    for (const r of records) {
      if (r.key === 'restaurantModuleEnabled') {
        result.restaurantModuleEnabled = r.value !== 'false';
      } else if (r.key === 'restaurantEnabledSubcategories') {
        try {
          const parsed = JSON.parse(r.value);
          if (Array.isArray(parsed)) result.enabledSubcategories = parsed;
        } catch {}
      } else if (r.key === 'restaurantEnabledPlans') {
        try {
          const parsed = JSON.parse(r.value);
          if (Array.isArray(parsed)) result.enabledPlans = parsed;
        } catch {}
      }
    }
    return result;
  } catch {
    return DEFAULT_RESTAURANT_PLATFORM_CONTROL;
  }
}
