'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  PlusCircle,
  Shield,
  Building,
  LogOut,
  ChevronDown,
  User,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowLeft,
  Settings,
  Home,
  BookOpen,
  Store,
  Mic,
  Palette,
  Check,
} from 'lucide-react';
import { VoiceEntryModal } from '@/components/voice/VoiceEntryModal';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/i18n/context';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useModuleConfig } from '@/hooks/useModuleConfig';
import { useAppTheme } from '@/context/ThemeContext';
import { LanguageSelector } from '@/components/shared/LanguageSelector';

interface HeaderProps {
  onOpenMobileSidebar: () => void;
  onOpenQuickActionModal: (actionType: string) => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebarCollapse?: () => void;
}

export function Header({
  onOpenMobileSidebar,
  onOpenQuickActionModal,
  isSidebarCollapsed,
  onToggleSidebarCollapse,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { t, locale } = useTranslation();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);

  const userMenuRef = useRef<HTMLDivElement>(null);

  // Global document click/touch listener for immediate outside dismissal on any mobile or desktop device
  useEffect(() => {
    if (!showUserMenu) return;

    const handleOutsideInteraction = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (showUserMenu && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setShowUserMenu(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideInteraction);
    document.addEventListener('touchstart', handleOutsideInteraction, { passive: true });

    return () => {
      document.removeEventListener('mousedown', handleOutsideInteraction);
      document.removeEventListener('touchstart', handleOutsideInteraction);
    };
  }, [showUserMenu]);

  const { user, activeBusiness, logout } = useAuth();
  const { isFreeKhata, canAccessCommercial, isAllowed } = useEntitlements();
  const moduleConfig = useModuleConfig();
  const { themeId, setTheme, themes } = useAppTheme();

  const getMonogram = () => {
    if (!user?.name) return 'U';
    const parts = user.name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const isSuperAdmin = user?.platformRole === 'SUPER_ADMIN';

  // Compute readable page title for top context
  const isGharKharcha = pathname.startsWith('/ghar-kharcha');
  const isFreeKhataRoute = pathname.startsWith('/free-khata');

  // New Bill permission check: STRICTLY FALSE for Free Khata users, Free Khata route, Ghar Kharcha, or non-commercial users
  const showNewBill =
    !isSuperAdmin &&
    !isFreeKhata &&
    canAccessCommercial &&
    !isGharKharcha &&
    !isFreeKhataRoute &&
    isAllowed('canCreateInvoices');

  // Back navigation check: if not on root/primary home screens, allow going back
  const canGoBack =
    pathname !== '/' &&
    pathname !== '/platform-admin' &&
    pathname !== '/free-khata' &&
    pathname !== '/ghar-kharcha';

  const handleBackNavigation = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push(isSuperAdmin ? '/platform-admin' : '/');
    }
  };

  return (
    <header className="print:hidden sticky top-0 z-[45] h-14 sm:h-16 bg-white border-b border-slate-200/80 px-2.5 sm:px-5 flex items-center justify-between gap-2">
      {/* Left: Sidebar Toggle, Back, Compact Business Title */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-1.5 sm:p-2 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
          aria-label="Open sidebar menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Desktop Sidebar Collapse / Re-Open Button */}
        {onToggleSidebarCollapse && (
          <button
            type="button"
            onClick={onToggleSidebarCollapse}
            className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer shrink-0 ${
              isSidebarCollapsed
                ? 'bg-[#173653] text-white border-[#173653] hover:bg-[#071D35] shadow-[0_0_14px_rgba(40,120,206,0.35)]'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
            }`}
            title={isSidebarCollapsed ? (locale === 'hi' ? 'मेनू खोलें' : 'Open Menu') : (locale === 'hi' ? 'मेनू छुपाएं' : 'Hide Menu')}
            aria-label={isSidebarCollapsed ? 'Open sidebar menu' : 'Hide sidebar menu'}
          >
            {isSidebarCollapsed ? (
              <>
                <PanelLeftOpen className="w-4 h-4" />
                <span>{locale === 'hi' ? 'मेनू खोलें' : 'Menu'}</span>
              </>
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}

        {/* Back Button to previous screen */}
        {canGoBack && (
          <button
            type="button"
            onClick={handleBackNavigation}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0 border border-slate-200/70"
            title="Go back"
            aria-label="Go back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}

        {/* Compact Workspace Name (Logo shown on mobile only; desktop sidebar already shows logo) */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="lg:hidden h-7 w-7 rounded-lg overflow-hidden bg-white border border-slate-200/90 flex items-center justify-center p-0.5 shrink-0">
            <img src="/pakka-chittha-logo.png" alt="Pakka Chittha" className="h-full w-auto object-contain" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-xs sm:text-sm text-[#173653] truncate block leading-tight max-w-[130px] sm:max-w-[260px]">
                {isSuperAdmin
                  ? 'Platform Control Center'
                  : isGharKharcha
                  ? 'Ghar Kharcha'
                  : isFreeKhataRoute
                  ? 'Personal Khata'
                  : (activeBusiness?.name || 'Pakka Chittha')}
              </span>
              {activeBusiness?.gstin && !isSuperAdmin && !isGharKharcha && !isFreeKhataRoute && (
                <span className="hidden xl:inline-block text-[10px] text-slate-400 font-mono truncate">
                  • {activeBusiness.gstin}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Essential Global Controls Only */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Quick POS / New Bill CTA */}
        {showNewBill && (
          <Link
            href={moduleConfig.isRestaurant ? '/restaurant/pos' : '/invoices/new'}
            className="hidden sm:inline-flex items-center gap-1.5 bg-[#102A43] hover:bg-[#071D35] text-white text-xs font-semibold px-3 py-1.5 rounded-xl shadow-xs transition-all cursor-pointer shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5 text-white" />
            <span>{moduleConfig.isRestaurant ? (locale === 'hi' ? 'POS बिल' : 'POS Bill') : t('dashboard.newBill')}</span>
          </Link>
        )}

        {/* Smart Voice Entry */}
        {!isSuperAdmin && (
          <button
            type="button"
            onClick={() => setVoiceModalOpen(true)}
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl bg-[#EBF3FA] hover:bg-[#DDE9F5] text-[#1761A0] border border-blue-200/80 text-xs font-bold transition-all cursor-pointer shrink-0"
            title={locale === 'hi' ? 'वॉइस एंट्री' : 'Voice Entry'}
            aria-label="Voice Entry"
          >
            <Mic className="w-3.5 h-3.5 text-[#1761A0]" />
            <span className="hidden md:inline">{locale === 'hi' ? 'वॉइस' : 'Voice'}</span>
          </button>
        )}

        {/* Global Multi-Language Selector */}
        <LanguageSelector variant="header" />

        {/* User Account Menu */}
        <div ref={userMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-1.5 p-1 pr-1.5 rounded-lg hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-all cursor-pointer"
            aria-label="User account menu"
          >
            <div className={`w-7 h-7 sm:w-7.5 sm:h-7.5 rounded-lg text-white flex items-center justify-center font-bold text-xs shadow-2xs ${
              isSuperAdmin ? 'bg-purple-950 text-purple-200 border border-purple-800' : 'bg-[#071F38]'
            }`}>
              {isSuperAdmin ? 'SA' : getMonogram()}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-xs font-semibold text-slate-900 leading-tight truncate max-w-[100px]">
                {user?.name || 'Account'}
              </p>
              <p className="text-[10px] text-slate-500 leading-tight">
                {isSuperAdmin ? 'Super Admin' : activeBusiness?.role || 'Staff'}
              </p>
            </div>
            <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400" />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 top-full mt-2 w-60 bg-white rounded-xl shadow-lg border border-slate-200 p-2 text-xs z-[70] animate-in fade-in slide-in-from-top-1">
                <div className="px-3 py-2 border-b border-slate-100 mb-1">
                  <p className="font-semibold text-slate-900 truncate">{user?.name || 'User'}</p>
                  <p className="text-[10px] text-slate-500 truncate">{user?.email}</p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <Building className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="text-[10px] font-medium text-slate-700 truncate">
                      {isSuperAdmin
                        ? 'Platform Management (Super Admin)'
                        : isGharKharcha
                        ? 'Ghar Kharcha Household'
                        : isFreeKhataRoute
                        ? 'Personal Khata'
                        : activeBusiness?.name || 'Workspace'}
                    </span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  {/* USER THEME SELECTOR */}
                  <div className="px-2 py-1.5 bg-slate-50 rounded-lg mb-1 space-y-1.5">
                    <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1 px-1">
                      <Palette className="w-3 h-3" />
                      <span>{locale === 'hi' ? 'थीम चुनें (Theme)' : 'Theme'}</span>
                    </span>
                    <div className="flex items-center gap-1.5 px-1">
                      {themes.map((th) => {
                        const active = themeId === th.id;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => setTheme(th.id)}
                            title={locale === 'hi' ? th.nameHi : th.name}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                              active
                                ? 'ring-2 ring-offset-1 ring-slate-900 scale-105'
                                : 'border-slate-200 hover:scale-105 opacity-85 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: th.sidebarBg }}
                          >
                            {active ? (
                              <Check className="w-3.5 h-3.5 text-white" />
                            ) : (
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: th.sidebarActive }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* DEDICATED WORKSPACE MODE SWITCHER (AVAILABLE TO ALL USERS ON ANY PLAN) */}
                  <div className="px-2 py-1 bg-slate-50 rounded-lg mb-1 space-y-0.5">
                    <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 block px-1 py-0.5">
                      मोड बदलें (Switch Mode)
                    </span>
                    <Link
                      href="/ghar-kharcha"
                      onClick={() => setShowUserMenu(false)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors text-[11px] font-semibold ${
                        isGharKharcha
                          ? 'bg-emerald-100 text-emerald-900 font-bold'
                          : 'text-slate-700 hover:text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      <Home className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Switch to Ghar Kharcha</span>
                    </Link>
                    <Link
                      href="/free-khata"
                      onClick={() => setShowUserMenu(false)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors text-[11px] font-semibold ${
                        isFreeKhataRoute
                          ? 'bg-orange-100 text-[#EA580C] font-bold'
                          : 'text-slate-700 hover:text-[#EA580C] hover:bg-orange-50'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                      <span>Switch to Free Khata</span>
                    </Link>
                    <Link
                      href="/"
                      onClick={() => setShowUserMenu(false)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors text-[11px] font-semibold ${
                        !isGharKharcha && !isFreeKhataRoute
                          ? 'bg-blue-100 text-blue-900 font-bold'
                          : 'text-slate-700 hover:text-blue-700 hover:bg-blue-50'
                      }`}
                    >
                      <Store className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>Switch to Mera Vyapaar</span>
                    </Link>
                  </div>

                  {isSuperAdmin ? (
                    <>
                      <Link
                        href="/platform-admin"
                        onClick={() => setShowUserMenu(false)}
                        className="flex items-center gap-2 px-3 py-1.5 text-purple-700 hover:text-purple-900 hover:bg-purple-50 rounded-lg transition-colors font-medium"
                      >
                        <Shield className="w-3.5 h-3.5 text-purple-600" />
                        <span>Platform Admin</span>
                      </Link>
                      <Link
                        href="/platform-admin/settings"
                        onClick={() => setShowUserMenu(false)}
                        className="flex items-center gap-2 px-3 py-1.5 text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors"
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-400" />
                        <span>Platform Settings</span>
                      </Link>
                    </>
                  ) : (
                    <Link
                      href="/settings"
                      onClick={() => setShowUserMenu(false)}
                      className="flex items-center gap-2 px-3 py-1.5 text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors"
                    >
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>Business Settings</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowUserMenu(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors text-left font-medium cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-500" />
                    <span>{t('common.signOut')}</span>
                  </button>
                </div>
              </div>
          )}
        </div>
      </div>

      {/* Smart Voice Entry Modal */}
      <VoiceEntryModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
      />
    </header>
  );
}
