'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppThemeId = 'navy' | 'emerald' | 'indigo' | 'saffron' | 'ocean';

export interface AppThemeOption {
  id: AppThemeId;
  name: string;
  nameHi: string;
  sidebarBg: string;
  sidebarActive: string;
  appBg: string;
  previewSwatches: [string, string, string];
}

export const APP_THEMES: AppThemeOption[] = [
  {
    id: 'navy',
    name: 'Pakka Navy (Default)',
    nameHi: 'पक्का नेवी (डिफ़ॉल्ट)',
    sidebarBg: '#071D35',
    sidebarActive: '#1761A0',
    appBg: '#F3F6FA',
    previewSwatches: ['#071D35', '#1761A0', '#008A36'],
  },
  {
    id: 'emerald',
    name: 'Emerald Mint',
    nameHi: 'एमराल्ड मिंट',
    sidebarBg: '#062E24',
    sidebarActive: '#047857',
    appBg: '#F3FAF7',
    previewSwatches: ['#062E24', '#047857', '#10B981'],
  },
  {
    id: 'indigo',
    name: 'Royal Indigo',
    nameHi: 'रॉयल इंडिगो',
    sidebarBg: '#1E1B4B',
    sidebarActive: '#4338CA',
    appBg: '#F5F6FC',
    previewSwatches: ['#1E1B4B', '#4338CA', '#6366F1'],
  },
  {
    id: 'saffron',
    name: 'Warm Saffron',
    nameHi: 'वार्म सैफ्रॉन',
    sidebarBg: '#1F242D',
    sidebarActive: '#B45309',
    appBg: '#FAF8F4',
    previewSwatches: ['#1F242D', '#B45309', '#D97706'],
  },
  {
    id: 'ocean',
    name: 'Teal Ocean',
    nameHi: 'टील ओशन',
    sidebarBg: '#0B2D39',
    sidebarActive: '#0F766E',
    appBg: '#F2F8FA',
    previewSwatches: ['#0B2D39', '#0F766E', '#0284C7'],
  },
];

const THEME_STORAGE_KEY = 'pakkachittha_theme';

interface ThemeContextValue {
  themeId: AppThemeId;
  setTheme: (id: AppThemeId) => void;
  themes: AppThemeOption[];
}

const ThemeContext = createContext<ThemeContextValue>({
  themeId: 'navy',
  setTheme: () => {},
  themes: APP_THEMES,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeId] = useState<AppThemeId>('navy');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as AppThemeId | null;
      if (saved && APP_THEMES.some((t) => t.id === saved)) {
        setThemeId(saved);
        document.documentElement.setAttribute('data-theme', saved);
      } else {
        document.documentElement.setAttribute('data-theme', 'navy');
      }
    } catch {
      document.documentElement.setAttribute('data-theme', 'navy');
    }
  }, []);

  const setTheme = (id: AppThemeId) => {
    setThemeId(id);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, id);
      document.documentElement.setAttribute('data-theme', id);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <ThemeContext.Provider value={{ themeId, setTheme, themes: APP_THEMES }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
