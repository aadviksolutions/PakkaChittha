'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { TrialCountdownBanner } from '../subscription/TrialCountdownBanner';
import { TrialExpiredLockScreen } from '../subscription/TrialExpiredLockScreen';
import { ActionModalProvider, useActionModal } from '@/context/ActionModalContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';

import { MobileBottomNavigation } from './MobileBottomNavigation';
import { CinematicIntro } from '../welcome/CinematicIntro';
import { I18nProvider } from '@/i18n/context';
import { ThemeProvider } from '@/context/ThemeContext';
import { InactivityLockProvider } from '../security/InactivityLockProvider';
import { GlobalVoiceInputHelper } from '../voice/GlobalVoiceInputHelper';
import { AskPakkuWidget } from '../pakku/AskPakkuWidget';

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const { openAction } = useActionModal();
  const { activeBusiness, user, loading: authLoading } = useAuth();

  const isPublicMarketingPage =
    pathname === '/pricing' ||
    pathname === '/gst-billing-software' ||
    pathname === '/udhaar-khata-management' ||
    pathname === '/inventory-stock-software' ||
    pathname === '/ghar-kharcha-app' ||
    (pathname === '/' && !user);

  const isAuthPage =
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/complete-profile' ||
    pathname === '/select-mode' ||
    pathname === '/welcome' ||
    pathname.endsWith('/print') ||
    pathname.startsWith('/view/invoice/') ||
    pathname.startsWith('/v/') ||
    pathname.startsWith('/q/');

  const isKnowledgeHub = pathname.startsWith('/knowledge');
  const isPlatformAdmin = pathname.startsWith('/platform-admin');
  const isSuperAdmin = user?.platformRole === 'SUPER_ADMIN';

  const hasValidPhone = Boolean(user?.phone && user.phone.replace(/\D/g, '').length >= 10);
  const hasBusinessDetails =
    !activeBusiness || (Boolean(activeBusiness.name?.trim()) && Boolean(activeBusiness.tradeType?.trim()));

  const needsProfileCompletion =
    !isKnowledgeHub &&
    !isPlatformAdmin &&
    !isPublicMarketingPage &&
    !isAuthPage &&
    !authLoading &&
    Boolean(user) &&
    !user?.email?.startsWith('demo@') &&
    !isSuperAdmin &&
    (!hasValidPhone || !hasBusinessDetails);

  React.useEffect(() => {
    if (needsProfileCompletion && typeof window !== 'undefined') {
      window.location.replace('/complete-profile');
    }
  }, [needsProfileCompletion]);

  if (isKnowledgeHub) {
    return (
      <div className="min-h-screen bg-white text-slate-900 selection:bg-emerald-100 selection:text-emerald-900 font-sans">
        {children}
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
        {children}
      </div>
    );
  }

  if (isPublicMarketingPage) {
    return (
      <>
        {pathname === '/' && <CinematicIntro />}
        {children}
      </>
    );
  }

  if (isAuthPage) {
    return (
      <>
        <CinematicIntro />
        <div className="min-h-screen bg-slate-50 text-slate-900">{children}</div>
      </>
    );
  }

  // Account lock calculation: when trial has expired and user has no active paid subscription
  const sub = activeBusiness?.subscription;
  const isFreeKhata = sub?.plan === 'FREE_KHATA';
  const isTrial = Boolean(sub?.isTrial || sub?.status === 'TRIALING' || sub?.plan === 'FREE_TRIAL');
  const isExpired = Boolean(sub?.isExpired || sub?.status === 'EXPIRED' || sub?.status === 'SUSPENDED');
  const isGharKharcha = pathname.startsWith('/ghar-kharcha');
  const isLocked = !isSuperAdmin && !isFreeKhata && !isGharKharcha && isTrial && isExpired && pathname !== '/subscription';

  return (
    <div className="min-h-screen bg-[var(--pc-app-bg)] print:bg-white flex flex-col overflow-x-hidden font-sans text-[#172B4D] selection:bg-[#EBF3FA] transition-colors duration-300">
      <div className="print:hidden">
        <CinematicIntro />
      </div>
      {/* Sidebar Navigation */}
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        isCollapsed={desktopCollapsed}
        onToggleCollapse={() => setDesktopCollapsed((prev) => !prev)}
      />

      {/* Main Content Area with dynamic left padding for sidebar */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] print:pl-0 ${
          desktopCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        {/* Trial Countdown Top Banner (appears prominently during last 72 hours) */}
        <TrialCountdownBanner />

        {/* Top Header */}
        <Header
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenQuickActionModal={(type) => openAction(type)}
          isSidebarCollapsed={desktopCollapsed}
          onToggleSidebarCollapse={() => setDesktopCollapsed((prev) => !prev)}
        />

        {/* Dynamic Page Container with bottom padding for mobile navigation bar */}
        <main className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-7 pb-24 sm:pb-28 lg:pb-8 max-w-7xl w-full mx-auto print:p-0 print:pb-0 print:max-w-none print-report-root">
          {isLocked ? (
            <TrialExpiredLockScreen businessName={activeBusiness?.name} />
          ) : (
            children
          )}
        </main>

        {/* Mobile-First Sticky Bottom Navigation Bar */}
        <MobileBottomNavigation onOpenMobileMenu={() => setMobileSidebarOpen(true)} />
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <I18nProvider>
        <ThemeProvider>
          <ActionModalProvider>
          <ToastProvider>
            <InactivityLockProvider>
              <GlobalVoiceInputHelper />
              {/* Temporarily hidden per user request; keep intact for easy re-enable */}
              {/* <AskPakkuWidget /> */}
              <React.Suspense
                fallback={
                  <div className="min-h-screen bg-[#fcfbf9] flex items-center justify-center">
                    <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                  </div>
                }
              >
                <AppShellInner>{children}</AppShellInner>
              </React.Suspense>
            </InactivityLockProvider>
          </ToastProvider>
          </ActionModalProvider>
        </ThemeProvider>
      </I18nProvider>
    </AuthProvider>
  );
}
