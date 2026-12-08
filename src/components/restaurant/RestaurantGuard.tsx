'use client';

import React from 'react';
import Link from 'next/link';
import { UtensilsCrossed, ArrowLeft, Settings } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useModuleConfig } from '@/hooks/useModuleConfig';

export function RestaurantGuard({ children }: { children: React.ReactNode }) {
  const { loading } = useAuth();
  const moduleConfig = useModuleConfig();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#173653] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!moduleConfig.isRestaurant) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-[#173653] flex items-center justify-center mx-auto">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#071D35]">
              Restaurant Module Not Active
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              The Restaurant Management &amp; POS module is only activated for businesses categorized under Restaurant, Cafe, Fast Food, Cloud Kitchen, Bakery, Food Court, Sweet Shop, or Hotel Restaurant.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold hover:bg-[#071D35] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Dashboard</span>
            </Link>
            <Link
              href="/settings"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Business Settings</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
