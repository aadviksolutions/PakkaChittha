'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  UtensilsCrossed,
  ChefHat,
  LayoutGrid,
  BookOpen,
  Package,
  Calendar,
  QrCode,
  BarChart3,
  TrendingUp,
  Wallet,
  Receipt,
  AlertTriangle,
  Clock,
  RefreshCw,
  ArrowUpRight,
  Users,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useModuleConfig } from '@/hooks/useModuleConfig';
import { useTranslation } from '@/i18n/context';

interface DashboardResponse {
  kpis: {
    totalSales: number;
    totalOrders: number;
    dineInOrders: number;
    takeawayOrders: number;
    deliveryOrders: number;
    runningTables: number;
    availableTables: number;
    reservedTables: number;
    totalTables: number;
    pendingKitchenOrders: number;
    totalCollections: number;
    expenses: number;
    estimatedProfit: number;
  };
  bestSellingProducts: Array<{ name: string; quantity: number; revenue: number }>;
  lowStockIngredients: Array<{
    id: string;
    name: string;
    currentStockDisplay: number;
    lowStockDisplay: number;
    displayUnit: string;
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    orderType: string;
    status: string;
    total: number;
    paidAmount: number;
    createdAt: string;
    itemCount: number;
  }>;
}

export function RestaurantDashboardView() {
  const { activeBusiness } = useAuth();
  const moduleConfig = useModuleConfig();
  const { locale } = useTranslation();
  const isHi = locale === 'hi';
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('today');
  const [branchId, setBranchId] = useState<string>('ALL');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ period, branchId });
      const res = await fetch(`/api/restaurant/dashboard?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (json.success) {
        setData(json);
      }
    } catch (err) {
      console.error('Failed to load restaurant dashboard', err);
    } finally {
      setLoading(false);
    }
  }, [period, branchId]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const kpis = data?.kpis;
  const formatInr = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-[#173653] text-white">
              {moduleConfig.subcategory || 'Restaurant'} POS
            </span>
            <span className="text-xs font-medium text-slate-500">
              • {isHi ? 'लाइव संचालन व किचन नियंत्रण' : 'Live Operations & Kitchen Control'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#071D35] tracking-tight mt-1">
            {activeBusiness?.name || (isHi ? 'रेस्टोरेंट' : 'Restaurant')} {isHi ? 'डैशबोर्ड' : 'Dashboard'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Branch Filter */}
          {activeBusiness?.branches && activeBusiness.branches.length > 0 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#173653]"
            >
              <option value="ALL">{isHi ? 'सभी शाखाएं' : 'All Branches'}</option>
              {activeBusiness.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          {/* Date Period Filter */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            {[
              { id: 'today', label: isHi ? 'आज' : 'Today' },
              { id: 'week', label: isHi ? '7 दिन' : '7 Days' },
              { id: 'month', label: isHi ? 'इस माह' : 'This Month' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id as 'today' | 'week' | 'month')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  period === p.id
                    ? 'bg-white text-[#173653] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={fetchDashboard}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title={isHi ? 'डैशबोर्ड रिफ्रेश करें' : 'Refresh Dashboard'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <Link
            href="/restaurant/pos"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008A36] hover:bg-[#006B2B] text-white text-xs font-semibold transition-colors shadow-xs"
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>{isHi ? 'क्विक POS खोलें' : 'Open Quick POS'}</span>
          </Link>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{isHi ? 'कुल बिक्री' : 'Sales'}</span>
            <TrendingUp className="w-4 h-4 text-[#008A36]" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[#071D35] tabular-nums">
            {formatInr(kpis?.totalSales || 0)}
          </p>
          <p className="text-[11px] text-slate-500">
            {kpis?.totalOrders || 0} {isHi ? 'ऑर्डर' : 'orders'} ({kpis?.dineInOrders || 0} {isHi ? 'डाइन-इन' : 'Dine-in'} • {kpis?.takeawayOrders || 0} {isHi ? 'टेकअवे' : 'Takeaway'} • {kpis?.deliveryOrders || 0} {isHi ? 'डिलीवरी' : 'Delivery'})
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{isHi ? 'टेबल स्थिति' : 'Tables Status'}</span>
            <LayoutGrid className="w-4 h-4 text-[#2878CE]" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[#071D35] tabular-nums">
            {kpis?.runningTables || 0} {isHi ? 'चालू' : 'Running'}
          </p>
          <p className="text-[11px] text-slate-500">
            <span className="text-emerald-700 font-semibold">{kpis?.availableTables || 0} {isHi ? 'खाली' : 'Available'}</span> •{' '}
            <span className="text-amber-700 font-semibold">{kpis?.reservedTables || 0} {isHi ? 'बुक' : 'Reserved'}</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{isHi ? 'किचन कतार' : 'Kitchen Queue'}</span>
            <ChefHat className="w-4 h-4 text-[#173653]" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[#071D35] tabular-nums">
            {kpis?.pendingKitchenOrders || 0} {isHi ? 'लंबित KOT' : 'Pending KOTs'}
          </p>
          <Link
            href="/restaurant/kds"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2878CE] hover:underline"
          >
            <span>{isHi ? 'किचन डिस्प्ले खोलें' : 'Open Kitchen Display'}</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{isHi ? 'कलेक्शन व मुनाफा' : 'Collections & Profit'}</span>
            <Wallet className="w-4 h-4 text-[#008A36]" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[#008A36] tabular-nums">
            {formatInr(kpis?.totalCollections || 0)}
          </p>
          <p className="text-[11px] text-slate-500">
            {isHi ? 'खर्च' : 'Expenses'}: {formatInr(kpis?.expenses || 0)} • {isHi ? 'अनुमानित लाभ' : 'Est. Profit'}:{' '}
            <strong className={((kpis?.estimatedProfit || 0) >= 0) ? 'text-emerald-700' : 'text-rose-600'}>
              {formatInr(kpis?.estimatedProfit || 0)}
            </strong>
          </p>
        </div>
      </div>

      {/* Quick Restaurant Modules Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
          {isHi ? 'रेस्टोरेंट संचालन' : 'Restaurant Operations'}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            { label: isHi ? 'क्विक POS' : 'Quick POS', href: '/restaurant/pos', icon: UtensilsCrossed, color: 'text-[#008A36] bg-emerald-50 border-emerald-200' },
            { label: isHi ? 'टेबल्स' : 'Tables', href: '/restaurant/tables', icon: LayoutGrid, color: 'text-[#173653] bg-slate-50 border-slate-200' },
            { label: isHi ? 'किचन KDS' : 'Kitchen KDS', href: '/restaurant/kds', icon: ChefHat, color: 'text-[#2878CE] bg-blue-50 border-blue-200' },
            { label: isHi ? 'मेनू' : 'Menu', href: '/restaurant/menu', icon: BookOpen, color: 'text-[#173653] bg-slate-50 border-slate-200' },
            { label: isHi ? 'रेसिपी व स्टॉक' : 'Recipes', href: '/restaurant/recipes', icon: Package, color: 'text-[#173653] bg-slate-50 border-slate-200' },
            { label: isHi ? 'बुकिंग' : 'Bookings', href: '/restaurant/reservations', icon: Calendar, color: 'text-[#173653] bg-slate-50 border-slate-200' },
            { label: isHi ? 'QR मेनू' : 'QR Menu', href: '/restaurant/qr-ordering', icon: QrCode, color: 'text-[#008A36] bg-emerald-50 border-emerald-200' },
            { label: isHi ? 'रिपोर्ट्स' : 'Reports', href: '/restaurant/reports', icon: BarChart3, color: 'text-[#173653] bg-slate-50 border-slate-200' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-slate-200 hover:border-[#173653] hover:bg-slate-50 transition-all text-center"
              >
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${item.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold text-slate-800">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Order Type Breakdown + Best Sellers + Low Stock Ingredients */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Best-Selling Dishes */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-bold text-[#071D35]">{isHi ? 'सर्वाधिक बिकने वाले आइटम' : 'Best-Selling Items'}</h3>
            <Link href="/restaurant/reports" className="text-xs font-semibold text-[#2878CE] hover:underline">
              {isHi ? 'पूरी रिपोर्ट' : 'Full Report'}
            </Link>
          </div>
          {data?.bestSellingProducts && data.bestSellingProducts.length > 0 ? (
            <div className="space-y-2">
              {data.bestSellingProducts.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-50 last:border-0">
                  <div>
                    <p className="font-semibold text-slate-800">{item.name}</p>
                    <p className="text-[11px] text-slate-500">{item.quantity} {isHi ? 'बिके' : 'sold'}</p>
                  </div>
                  <span className="font-bold text-[#071D35] tabular-nums">{formatInr(item.revenue)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">{isHi ? 'इस अवधि में अभी तक कोई बिक्री नहीं हुई।' : 'No sales recorded in this period yet.'}</p>
          )}
        </div>

        {/* Low-Stock Ingredients */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-bold text-[#071D35] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>{isHi ? 'कम स्टॉक सामग्री' : 'Low-Stock Ingredients'}</span>
            </h3>
            <Link href="/restaurant/recipes" className="text-xs font-semibold text-[#2878CE] hover:underline">
              {isHi ? 'स्टॉक प्रबंधित करें' : 'Manage Stock'}
            </Link>
          </div>
          {data?.lowStockIngredients && data.lowStockIngredients.length > 0 ? (
            <div className="space-y-2">
              {data.lowStockIngredients.map((mat) => (
                <div key={mat.id} className="flex items-center justify-between p-2 rounded-lg bg-rose-50/60 border border-rose-200/70 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{mat.name}</p>
                    <p className="text-[10.5px] text-slate-500">
                      {isHi ? 'अलर्ट सीमा:' : 'Alert below:'} {mat.lowStockDisplay} {mat.displayUnit}
                    </p>
                  </div>
                  <span className="font-bold text-rose-700 tabular-nums">
                    {mat.currentStockDisplay} {mat.displayUnit}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">{isHi ? 'सभी कच्चे माल का स्टॉक पर्याप्त है।' : 'All raw material stocks are healthy.'}</p>
          )}
        </div>

        {/* Recent Restaurant Orders */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-bold text-[#071D35]">{isHi ? 'हाल के ऑर्डर' : 'Recent Orders'}</h3>
            <Link href="/restaurant/pos" className="text-xs font-semibold text-[#2878CE] hover:underline">
              {isHi ? 'POS स्क्रीन' : 'POS Screen'}
            </Link>
          </div>
          {data?.recentOrders && data.recentOrders.length > 0 ? (
            <div className="space-y-2">
              {data.recentOrders.map((ord) => (
                <div key={ord.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-50 last:border-0">
                  <div>
                    <p className="font-semibold text-slate-800">{ord.orderNumber}</p>
                    <p className="text-[10.5px] text-slate-500">
                      {ord.orderType} • {ord.itemCount} {isHi ? 'आइटम' : 'items'} • {ord.status}
                    </p>
                  </div>
                  <span className="font-bold text-[#071D35] tabular-nums">{formatInr(ord.total)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">{isHi ? 'अभी तक कोई हालिया ऑर्डर नहीं है।' : 'No recent orders yet.'}</p>
          )}
        </div>
      </div>
    </div>
  );
}
