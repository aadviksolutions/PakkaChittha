'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSearchParams, useRouter } from 'next/navigation';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { LowStockAlertCard } from '@/components/dashboard/LowStockAlertCard';
import { SubscriptionUsageCard } from '@/components/dashboard/SubscriptionUsageCard';
import { GstOverviewCard } from '@/components/dashboard/GstOverviewCard';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/i18n/context';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useModuleConfig } from '@/hooks/useModuleConfig';
import { RestaurantDashboardView } from '@/components/restaurant/RestaurantDashboardView';
import { Shield, AlertTriangle, PlusCircle } from 'lucide-react';

const SalesCollectionsChart = dynamic(
  () => import('@/components/dashboard/SalesCollectionsChart').then((m) => m.SalesCollectionsChart),
  {
    loading: () => (
      <div className="h-64 rounded-2xl bg-white/60 p-6 animate-pulse border border-slate-200/60" />
    ),
    ssr: false,
  }
);

const RecentTransactionsTable = dynamic(
  () => import('@/components/dashboard/RecentTransactionsTable').then((m) => m.RecentTransactionsTable),
  {
    loading: () => (
      <div className="h-72 rounded-2xl bg-white/60 p-6 animate-pulse border border-slate-200/60" />
    ),
    ssr: false,
  }
);

const OutstandingWatchlist = dynamic(
  () => import('@/components/dashboard/OutstandingWatchlist').then((m) => m.OutstandingWatchlist),
  {
    loading: () => (
      <div className="h-48 rounded-2xl bg-white/60 p-6 animate-pulse border border-slate-200/60" />
    ),
    ssr: false,
  }
);

function DashboardContent() {
  const router = useRouter();
  const { t } = useTranslation();
  const { activeBusiness, user, loading } = useAuth();
  const { isFreeKhata, isAllowed, isSuperAdmin } = useEntitlements();
  const moduleConfig = useModuleConfig();
  const searchParams = useSearchParams();
  const hasForbiddenError = searchParams.get('error') === 'forbidden_admin_access';

  React.useEffect(() => {
    if (loading) return;
    if (isSuperAdmin) {
      router.replace('/platform-admin');
      return;
    }
    if (isFreeKhata) {
      router.replace('/free-khata');
    } else if (!activeBusiness && user) {
      router.replace('/ghar-kharcha');
    }
  }, [isFreeKhata, activeBusiness, user, loading, router, isSuperAdmin]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-slate-800 px-4">
        <div className="w-10 h-10 border-3 border-[#EA580C] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-semibold text-slate-600">PakkaChittha khol rahe hain...</p>
      </div>
    );
  }

  // If user is Super Admin, strictly route them to the Platform Admin panel (no store billing/stock)
  if (isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center text-slate-500 text-xs">
        <div className="w-6 h-6 border-2 border-[#00B887] border-t-transparent rounded-full animate-spin mb-3" />
        <span className="font-semibold text-slate-700">Opening Platform Administration...</span>
        <p className="text-[11px] text-slate-400 mt-1">Taking you to the Super Admin control center.</p>
      </div>
    );
  }

  // If user is on permanent Free Khata, strictly route them to the Free Khata ledger dashboard
  if (isFreeKhata) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center text-slate-500 text-xs">
        <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-3" />
        <span className="font-semibold text-slate-700">Opening your Free Udhaar Khata...</span>
        <p className="text-[11px] text-slate-400 mt-1">Taking you to your personal lending &amp; borrowing ledger.</p>
      </div>
    );
  }

  // If user has no active business (e.g. Household Ghar Kharcha user), route to Ghar Kharcha
  if (!activeBusiness && user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center text-slate-500 text-xs">
        <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-3" />
        <span className="font-semibold text-slate-700">Opening Ghar Kharcha...</span>
        <p className="text-[11px] text-slate-400 mt-1">Taking you to your household expenses and budget.</p>
      </div>
    );
  }

  // Centralized Category Activation: Restaurant businesses get dedicated Restaurant Dashboard
  if (moduleConfig.isRestaurant) {
    return <RestaurantDashboardView />;
  }

  return (
    <div className="space-y-5 pb-8">
      {/* Forbidden access notice if redirected from platform admin */}
      {hasForbiddenError && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Access Restricted:</strong> Platform Administration is accessible only to SUPER_ADMIN platform owners.
          </span>
        </div>
      )}

      {/* Super Admin Notice Banner */}
      {isSuperAdmin && (
        <div className="p-3.5 rounded-xl bg-purple-50/80 border border-purple-200 text-purple-950 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-purple-600 shrink-0" />
            <span>
              Signed in as <strong>SUPER_ADMIN</strong>. Platform workspace isolation remains active.
            </span>
          </div>
          <Link
            href="/platform-admin"
            className="px-3 py-1.5 bg-purple-900 text-white font-semibold rounded-lg hover:bg-purple-950 transition-colors shrink-0"
          >
            Open Admin Panel
          </Link>
        </div>
      )}

      {/* Welcome Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-[#071F38] tracking-tight">
              {t('dashboard.helloVyapari', { name: user?.name ? user.name.split(' ')[0] : 'Vyapari' })}
            </h1>
            <span className="text-[11px] font-bold text-[#00B887] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              {activeBusiness ? t('common.workspaceActive') : t('common.ready')}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span className="font-medium text-slate-600">{t('dashboard.businessStatus')}</span>
            <span className="text-slate-300 hidden xs:inline">•</span>
            <span className="text-slate-500">
              Workspace: <strong className="text-[#071F38]">{activeBusiness?.name || 'My Business'}</strong>
            </span>
            {activeBusiness?.gstin && (
              <>
                <span className="text-slate-300">•</span>
                <span className="font-mono text-slate-700 font-semibold text-[11px]">
                  GSTIN: {activeBusiness.gstin}
                </span>
              </>
            )}
          </p>
        </div>

        {!isFreeKhata && isAllowed('canCreateInvoices') && (
          <div className="flex items-center gap-2">
            <Link
              href="/invoices/new"
              className="inline-flex items-center gap-1.5 bg-[#00B887] hover:bg-[#009E74] text-white text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-sm shadow-emerald-500/20 active:scale-[0.98] transition-all cursor-pointer min-h-[44px]"
            >
              <PlusCircle className="w-4 h-4 text-white" />
              <span>{t('dashboard.addSaleBill')}</span>
            </Link>
          </div>
        )}
      </div>

      {/* 4 Summary KPI Cards */}
      <SummaryCards />

      {/* Quick Action Buttons (Adapted to assigned plan) */}
      <QuickActions
        onTriggerAction={(type) => {
          if (type === 'new_invoice') {
            router.push('/invoices/new');
          } else if (type === 'add_customer') {
            if (isFreeKhata) {
              router.push('/free-khata?action=new_contact');
            } else {
              router.push('/customers?action=new');
            }
          } else if (type === 'record_udhaar') {
            if (isFreeKhata) {
              router.push('/free-khata?action=gave');
            } else {
              router.push('/customers?view=ledger');
            }
          } else if (type === 'record_payment') {
            if (isFreeKhata) {
              router.push('/free-khata?action=received');
            } else {
              router.push('/invoices?view=payments');
            }
          } else if (type === 'switch_ghar_kharcha') {
            router.push('/ghar-kharcha');
          } else if (type === 'switch_free_khata') {
            router.push('/free-khata');
          } else if (type === 'new_purchase') {
            router.push('/purchases/new');
          } else if (type === 'new_item') {
            router.push('/inventory?action=new');
          } else if (type === 'whatsapp_reminder') {
            router.push(isFreeKhata ? '/free-khata?view=reminders' : '/whatsapp');
          } else if (type === 'view_reports') {
            router.push(isFreeKhata ? '/free-khata/reports' : '/reports');
          } else {
            router.push(isFreeKhata ? '/free-khata' : '/customers');
          }
        }}
      />

      {/* Main Two-Column Grid: Charts & Tables on Left, Widgets on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Column (2 spans): Sales & Collections Chart + Recent Invoices Table */}
        <div className="lg:col-span-2 space-y-5">
          <SalesCollectionsChart />

          <RecentTransactionsTable
            onViewInvoice={(tx) => {
              if (tx?.id) router.push(`/invoices/${tx.id}`);
            }}
          />
        </div>

        {/* Right Column (1 span): Subscription Status, Udhaar Watchlist & Low Stock Alerts */}
        <div className="lg:col-span-1 space-y-5">
          <SubscriptionUsageCard />

          <OutstandingWatchlist
            onSendReminder={(cust) => {
              const cleanPhone = (cust.phone || '').replace(/[^0-9]/g, '');
              const targetPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
              const text = encodeURIComponent(
                `Namaste ${cust.name} ji,\n\nThis is a friendly reminder regarding your pending balance of ₹${cust.totalOutstanding.toLocaleString('en-IN')}.\nKindly arrange the payment at your convenience.\nThank you! 🙏\n- Sent via Pakka Chittha`
              );
              if (typeof window !== 'undefined') {
                window.open(`https://wa.me/${targetPhone}?text=${text}`, '_blank');
              }
            }}
            onRecordCredit={(cust) => {
              router.push(`/customers?search=${encodeURIComponent(cust.name)}`);
            }}
          />

          {/* Low Stock Alerts (Growth & Scale Plans Only) */}
          {isAllowed('canLowStockAlerts') && <LowStockAlertCard />}
        </div>
      </div>

      {/* GST Filing & Tax Overview (Growth & Scale Plans Only) */}
      {isAllowed('canAdvancedReports') && <GstOverviewCard />}
    </div>
  );
}

export function AuthenticatedHomeView() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-400">Loading...</div>}>
      <DashboardContent />
    </Suspense>
  );
}

