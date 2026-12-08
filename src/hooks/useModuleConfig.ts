'use client';

import { useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  getModuleConfig,
  ModuleConfig,
  DEFAULT_RESTAURANT_PLATFORM_CONTROL,
} from '@/lib/categories/moduleConfig';

export function useModuleConfig(): ModuleConfig {
  const { activeBusiness, restaurantControl } = useAuth();

  return useMemo(() => {
    return getModuleConfig(
      activeBusiness,
      restaurantControl || DEFAULT_RESTAURANT_PLATFORM_CONTROL
    );
  }, [activeBusiness, restaurantControl]);
}
