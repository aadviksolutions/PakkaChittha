'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ModulePageShell } from '@/components/shared/ModulePageShell';
import {
  Building2,
  Landmark,
  QrCode,
  FileText,
  Upload,
  Trash2,
  Image as ImageIcon,
  CheckCircle2,
  Globe,
  Shield,
  Lock,
  KeyRound,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { UpiQrCode } from '@/components/shared/UpiQrCode';
import { useTranslation } from '@/i18n/context';
import { LanguageSelector } from '@/components/shared/LanguageSelector';
import { useAuth } from '@/context/AuthContext';
import { ALL_TRADE_TYPES, GENERAL_TRADE_TYPES, RESTAURANT_SUBCATEGORIES, isRestaurantTradeType } from '@/lib/categories/moduleConfig';

interface BusinessSettings {
  id: string;
  name: string;
  legalName?: string | null;
  tradeType?: string | null;
  businessCategory?: string | null;
  gstin?: string | null;
  state: string;
  address?: string | null;
  pincode?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  bankUpiId?: string | null;
  upiQrImageUrl?: string | null;
  upiBeneficiaryName?: string | null;
  invoiceTerms?: string | null;
  allowNegativeStock: boolean;
  logoUrl?: string | null;
}

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { refreshSession } = useAuth();
  const { t } = useTranslation();
  const [savingCategory, setSavingCategory] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const qrInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingPaymentDetails, setSavingPaymentDetails] = useState(false);
  const [settings, setSettings] = useState<BusinessSettings>({
    id: '',
    name: '',
    legalName: '',
    tradeType: 'Retail & Wholesale',
    businessCategory: 'GENERAL',
    gstin: '',
    state: 'Maharashtra (27)',
    address: '',
    pincode: '',
    bankName: '',
    bankAccountNumber: '',
    bankIfsc: '',
    bankUpiId: '',
    upiQrImageUrl: null,
    upiBeneficiaryName: '',
    invoiceTerms: '1. Payment due within 15 days.\n2. Goods once sold will not be taken back.\n3. Subject to local jurisdiction.',
    allowNegativeStock: false,
    logoUrl: null,
  });

  const [hasPin, setHasPin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [pinMessage, setPinMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchSettings();
    fetchPinStatus();
  }, []);

  const fetchPinStatus = async () => {
    try {
      const res = await fetch('/api/auth/pin');
      const data = await res.json();
      if (res.ok && data.success) {
        setHasPin(Boolean(data.hasPin));
      }
    } catch {
      // ignore
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pinInput)) {
      setPinMessage({ type: 'error', text: 'PIN must be exactly 6 numerical digits.' });
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinMessage({ type: 'error', text: 'Confirmation PIN does not match.' });
      return;
    }

    setSavingPin(true);
    setPinMessage(null);

    try {
      const res = await fetch('/api/auth/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set', pin: pinInput }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update PIN.');
      }

      setHasPin(true);
      setPinInput('');
      setPinConfirm('');
      setPinMessage({ type: 'success', text: '6-digit Security PIN updated successfully!' });
      toast.success('Security PIN saved successfully.');
    } catch (err: unknown) {
      setPinMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error setting PIN.',
      });
    } finally {
      setSavingPin(false);
    }
  };

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const [res, payRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/user/payment-details')
      ]);

      if (!res.ok) {
        throw new Error('Failed to load business settings');
      }
      const data = await res.json();
      let payDetails: any = null;
      if (payRes.ok) {
        const payData = await payRes.json();
        payDetails = payData.paymentDetails;
      }

      if (data.business) {
        setSettings({
          id: data.business.id || '',
          name: data.business.name || '',
          legalName: data.business.legalName || '',
          tradeType: data.business.tradeType || 'Retail & Wholesale',
          businessCategory: data.business.businessCategory || (isRestaurantTradeType(data.business.tradeType) ? 'RESTAURANT' : 'GENERAL'),
          gstin: data.business.gstin || '',
          state: data.business.state || 'Maharashtra (27)',
          address: data.business.address || '',
          pincode: data.business.pincode || '',
          bankName: data.business.bankName || '',
          bankAccountNumber: data.business.bankAccountNumber || '',
          bankIfsc: data.business.bankIfsc || '',
          bankUpiId: data.business.bankUpiId || payDetails?.upiId || '',
          upiQrImageUrl: data.business.upiQrImageUrl || payDetails?.upiQrImageUrl || null,
          upiBeneficiaryName: data.business.upiBeneficiaryName || payDetails?.upiBeneficiaryName || '',
          invoiceTerms: data.business.invoiceTerms || '1. Payment due within 15 days.\n2. Subject to local jurisdiction.',
          allowNegativeStock: Boolean(data.business.allowNegativeStock),
          logoUrl: data.business.logoUrl || null,
        });
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error fetching settings');
    } finally {
      setLoading(false);
    }
  };

  const handleLogoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'].includes(file.type)) {
      toast.error('Please upload a PNG, JPEG, WebP, or SVG image.');
      return;
    }

    if (file.size > 2.5 * 1024 * 1024) {
      toast.error('Logo file size must be under 2.5 MB.');
      return;
    }

    try {
      setUploadingLogo(true);
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/settings/logo', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to upload logo');
      }

      setSettings((prev) => ({ ...prev, logoUrl: data.logoUrl }));
      toast.success('Brand logo uploaded and applied to invoices successfully!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error uploading logo');
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    if (!confirm('Are you sure you want to remove your custom brand logo?')) return;

    try {
      setUploadingLogo(true);
      const res = await fetch('/api/settings/logo', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to remove logo');
      }

      setSettings((prev) => ({ ...prev, logoUrl: null }));
      toast.success('Brand logo removed. Invoice headers will display monogram.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error removing logo');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleQrFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a PNG, JPEG, or WebP image of your UPI QR code.');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      toast.error('QR code image file size must be under 3 MB.');
      return;
    }

    try {
      setUploadingQr(true);
      const formData = new FormData();
      formData.append('qrImage', file);
      if (settings.bankUpiId) formData.append('upiId', settings.bankUpiId);
      if (settings.upiBeneficiaryName) formData.append('upiBeneficiaryName', settings.upiBeneficiaryName);

      const res = await fetch('/api/user/payment-details', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to upload UPI QR image');
      }

      setSettings((prev) => ({
        ...prev,
        upiQrImageUrl: data.paymentDetails?.upiQrImageUrl || prev.upiQrImageUrl,
      }));
      toast.success('UPI QR Code uploaded successfully!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error uploading QR code');
    } finally {
      setUploadingQr(false);
      if (qrInputRef.current) qrInputRef.current.value = '';
    }
  };

  const handleRemoveQr = async () => {
    if (!confirm('Are you sure you want to remove your uploaded UPI QR Code?')) return;
    try {
      setUploadingQr(true);
      const res = await fetch('/api/user/payment-details', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to remove QR code');
      }
      setSettings((prev) => ({ ...prev, upiQrImageUrl: null }));
      toast.success('UPI QR Code removed. Dynamic QR will be generated from your UPI ID.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error removing QR code');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSavePaymentDetails = async () => {
    try {
      setSavingPaymentDetails(true);
      const res = await fetch('/api/user/payment-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upiId: settings.bankUpiId,
          upiBeneficiaryName: settings.upiBeneficiaryName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save payment details');
      }
      toast.success('मेरी Payment Details (UPI details) saved successfully!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error saving payment details');
    } finally {
      setSavingPaymentDetails(false);
    }
  };

  const handleSaveCategoryOnly = async () => {
    const selectedType = settings.tradeType || 'Retail & Wholesale';
    try {
      setSavingCategory(true);
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tradeType: selectedType }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update business category');
      }
      await refreshSession();
      router.refresh();
      toast.success(
        isRestaurantTradeType(selectedType)
          ? `Switched to ${selectedType} — Restaurant POS & Modules activated!`
          : `Switched to ${selectedType} — Standard PakkaChittha workspace activated!`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error updating business category');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings.name.trim()) {
      toast.error('Trade Business Name is required');
      return;
    }

    try {
      setSaving(true);
      const [res] = await Promise.all([
        fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settings),
        }),
        fetch('/api/user/payment-details', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            upiId: settings.bankUpiId,
            upiBeneficiaryName: settings.upiBeneficiaryName,
          }),
        }),
      ]);

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update settings');
      }

      toast.success('Business settings and payment details saved successfully!');
      await refreshSession();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error saving settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModulePageShell
      title="Business Settings & Workspace Profile"
      description="Configure your business legal details, custom brand logo, GST jurisdiction, bank account, UPI ID, and default invoice terms printed on all tax vouchers."
      targetPhase="Business Operations"
    >
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center text-slate-500 text-sm">
          Loading business configuration...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Business Category & Workspace Mode Switcher (All Business Users) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#173653]" />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Business Category &amp; Workspace Mode</h3>
                  <p className="text-[11px] text-slate-500">
                    Available for all business users. Switch between Standard Trade and Restaurant/Food POS anytime — all past data stays safe.
                  </p>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border shrink-0 self-start sm:self-center ${
                  isRestaurantTradeType(settings.tradeType)
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-[#173653] border-slate-200'
                }`}
              >
                {isRestaurantTradeType(settings.tradeType) ? 'Restaurant POS Mode' : 'Standard Business Mode'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 text-xs">
              <select
                value={settings.tradeType || 'Retail & Wholesale'}
                onChange={(e) => {
                  const val = e.target.value;
                  setSettings({
                    ...settings,
                    tradeType: val,
                    businessCategory: isRestaurantTradeType(val) ? 'RESTAURANT' : 'GENERAL',
                  });
                }}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 font-semibold focus:outline-none focus:border-[#173653] focus:bg-white"
              >
                {settings.tradeType &&
                  !ALL_TRADE_TYPES.some((t) => t === settings.tradeType) && (
                    <option value={settings.tradeType}>{settings.tradeType}</option>
                  )}
                <optgroup label="Retail, Trade &amp; Services (Standard PakkaChittha)">
                  {GENERAL_TRADE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Restaurant &amp; Food Business (Activates Restaurant POS)">
                  {RESTAURANT_SUBCATEGORIES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </optgroup>
              </select>

              <button
                type="button"
                onClick={handleSaveCategoryOnly}
                disabled={savingCategory}
                className="px-5 py-2.5 rounded-xl bg-[#173653] hover:bg-[#071D35] text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                {savingCategory ? 'Updating...' : 'Update Category'}
              </button>
            </div>
          </div>

          {/* Brand Logo & Visual Identity */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-sm text-slate-900">Brand Logo & Visual Identity</h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Printed on bills, invoices, and share links
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
              {/* Logo Preview Box */}
              <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 shadow-inner relative group">
                {settings.logoUrl ? (
                  <img
                    src={settings.logoUrl}
                    alt={settings.name || 'Business Logo'}
                    className="w-full h-full object-contain p-2"
                  />
                ) : (
                  <div className="text-center p-2">
                    <span className="font-black text-xl text-slate-400">
                      {settings.name
                        ? settings.name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')
                            .toUpperCase()
                        : 'LOGO'}
                    </span>
                    <span className="block text-[9px] text-slate-400 font-medium mt-0.5">Monogram</span>
                  </div>
                )}
              </div>

              {/* Upload Controls & Guidelines */}
              <div className="space-y-2 text-xs flex-1">
                <div>
                  <h4 className="font-semibold text-slate-800">Custom Business Logo</h4>
                  <p className="text-slate-500 text-[11px] leading-relaxed mt-0.5">
                    Upload your high-resolution business logo. Transparent PNG or SVG formats work best on A4 tax invoices and thermal receipts.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoFileSelect}
                    className="hidden"
                  />

                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg font-medium hover:bg-slate-800 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo Image'}</span>
                  </button>

                  {settings.logoUrl && (
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-medium hover:bg-rose-100 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-slate-400">Supported: PNG, JPG, WebP, SVG • Maximum size: 2.5 MB</p>
              </div>
            </div>
          </div>

          {/* General Business Identity */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Building2 className="w-4 h-4 text-emerald-600" />
              <h3 className="font-bold text-sm text-slate-900">General Business Identification</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Trade Business Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={settings.name}
                  onChange={(e) => setSettings({ ...settings, name: e.target.value })}
                  placeholder="e.g. Acme Enterprise"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Legal Registered Entity Name</label>
                <input
                  type="text"
                  value={settings.legalName || ''}
                  onChange={(e) => setSettings({ ...settings, legalName: e.target.value })}
                  placeholder="e.g. Acme Enterprise Private Limited"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Business Category / Industry
                </label>
                <select
                  value={settings.tradeType || 'Retail & Wholesale'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSettings({
                      ...settings,
                      tradeType: val,
                      businessCategory: isRestaurantTradeType(val) ? 'RESTAURANT' : 'GENERAL',
                    });
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                >
                  <optgroup label="Retail, Trade &amp; Services">
                    {GENERAL_TRADE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Restaurant &amp; Food Business (Activates Restaurant POS)">
                    {RESTAURANT_SUBCATEGORIES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </optgroup>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {isRestaurantTradeType(settings.tradeType)
                    ? 'Restaurant Mode Active: Tables, Menu, KOT/KDS, Recipes & QR Ordering will be enabled. Existing data is preserved.'
                    : 'Standard Trade Mode: Standard GST billing, inventory & udhaar workspace. Historical restaurant data (if any) stays preserved.'}
                </p>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">GSTIN Number (15 Characters)</label>
                <input
                  type="text"
                  maxLength={15}
                  value={settings.gstin || ''}
                  onChange={(e) => setSettings({ ...settings, gstin: e.target.value.toUpperCase() })}
                  placeholder="e.g. 27AAAAA0000A1Z5"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono font-bold uppercase focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">State / POS Jurisdiction</label>
                <input
                  type="text"
                  value={settings.state}
                  onChange={(e) => setSettings({ ...settings, state: e.target.value })}
                  placeholder="e.g. Maharashtra (27)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                />
              </div>

              <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Registered Business Address</label>
                  <input
                    type="text"
                    value={settings.address || ''}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    placeholder="Shop No. 12, Commercial Complex, MG Road"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Postal Pincode</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={settings.pincode || ''}
                    onChange={(e) => setSettings({ ...settings, pincode: e.target.value })}
                    placeholder="400001"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* मेरी Payment Details / My Payment Details */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#EA580C]" />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">मेरी Payment Details / My Payment Details</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Save your official UPI ID, Beneficiary Name, and scannable UPI QR Code for instant client payments and WhatsApp reminders.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingPaymentDetails}
                onClick={handleSavePaymentDetails}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50 cursor-pointer self-start sm:self-auto shrink-0 shadow-2xs"
              >
                {savingPaymentDetails ? 'सेव हो रहा है...' : 'Save Payment Details'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 2 Cols: Form Fields */}
              <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1 flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#EA580C]" />
                    UPI ID / VPA <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={settings.bankUpiId || ''}
                    onChange={(e) => setSettings({ ...settings, bankUpiId: e.target.value.toLowerCase() })}
                    placeholder="e.g. yourname@okhdfcbank"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono lowercase focus:outline-none focus:ring-1 focus:ring-[#EA580C] focus:bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">GPay, PhonePe, Paytm or BHIM UPI ID</p>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    खाताधारक / Beneficiary Name
                  </label>
                  <input
                    type="text"
                    value={settings.upiBeneficiaryName || ''}
                    onChange={(e) => setSettings({ ...settings, upiBeneficiaryName: e.target.value })}
                    placeholder="e.g. Ramesh Kumar / Acme Enterprises"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#EA580C] focus:bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Name shown to customers upon scanning QR</p>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={settings.bankName || ''}
                    onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                    placeholder="e.g. HDFC Bank, ICICI Bank, State Bank of India"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Bank Account Number</label>
                  <input
                    type="text"
                    value={settings.bankAccountNumber || ''}
                    onChange={(e) => setSettings({ ...settings, bankAccountNumber: e.target.value })}
                    placeholder="e.g. 50200012345678"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Bank IFSC Code</label>
                  <input
                    type="text"
                    maxLength={11}
                    value={settings.bankIfsc || ''}
                    onChange={(e) => setSettings({ ...settings, bankIfsc: e.target.value.toUpperCase() })}
                    placeholder="e.g. HDFC0001234"
                    className="w-full max-w-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono uppercase focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Right Col: UPI QR Image Upload & Preview Card */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                <input
                  ref={qrInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleQrFileSelect}
                  className="hidden"
                />

                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  UPI QR Code (Invoice & Reminder)
                </span>

                {settings.upiQrImageUrl ? (
                  <div className="space-y-3 flex flex-col items-center">
                    <div className="w-36 h-36 bg-white p-2 rounded-xl border border-slate-200 shadow-xs flex items-center justify-center overflow-hidden">
                      <img
                        src={settings.upiQrImageUrl}
                        alt="Saved UPI QR Code"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={uploadingQr}
                        onClick={() => qrInputRef.current?.click()}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded-lg text-[10.5px] font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        {uploadingQr ? 'Uploading...' : 'Replace QR'}
                      </button>
                      <button
                        type="button"
                        disabled={uploadingQr}
                        onClick={handleRemoveQr}
                        className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[10.5px] font-semibold hover:bg-rose-100 transition-colors cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <span className="text-[10px] text-emerald-700 font-bold block">✓ Custom QR Saved</span>
                  </div>
                ) : settings.bankUpiId ? (
                  <div className="space-y-3 flex flex-col items-center">
                    <UpiQrCode
                      upiId={settings.bankUpiId}
                      payeeName={settings.upiBeneficiaryName || settings.name || 'Merchant Store'}
                      amount={2499}
                      invoiceNumber="INV-SAMPLE"
                      size={130}
                    />
                    <button
                      type="button"
                      disabled={uploadingQr}
                      onClick={() => qrInputRef.current?.click()}
                      className="px-3 py-1.5 bg-[#EA580C] hover:bg-[#D94E00] text-white rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{uploadingQr ? 'Uploading...' : 'Upload QR Image'}</span>
                    </button>
                    <p className="text-[10px] text-slate-400">PNG, JPG, WebP (Max 3MB)</p>
                  </div>
                ) : (
                  <div className="py-6 px-4 text-center space-y-2">
                    <div className="w-12 h-12 rounded-xl bg-slate-200 flex items-center justify-center mx-auto text-slate-400">
                      <QrCode className="w-6 h-6" />
                    </div>
                    <p className="text-xs text-slate-500 font-medium">Enter a UPI ID or upload your QR</p>
                    <button
                      type="button"
                      disabled={uploadingQr}
                      onClick={() => qrInputRef.current?.click()}
                      className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[10.5px] font-bold hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                    >
                      <Upload className="w-3 h-3 text-emerald-400" />
                      <span>{uploadingQr ? 'Uploading...' : 'Upload QR Image'}</span>
                    </button>
                    <p className="text-[10px] text-slate-400">Scannable by Google Pay, PhonePe, Paytm, etc.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Invoice Terms & Operational Rules */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <FileText className="w-4 h-4 text-emerald-600" />
              <h3 className="font-bold text-sm text-slate-900">Invoice Terms & Operational Policy</h3>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Default Invoice Terms & Conditions (Printed in Invoice Footer)
                </label>
                <textarea
                  rows={3}
                  value={settings.invoiceTerms || ''}
                  onChange={(e) => setSettings({ ...settings, invoiceTerms: e.target.value })}
                  placeholder="Enter terms, return policy, payment due timelines, etc."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white leading-relaxed"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-800 text-xs">Allow Negative Stock Invoicing</p>
                  <p className="text-[11px] text-slate-500">
                    When enabled, allows creating invoices even if on-hand inventory count falls below zero.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.allowNegativeStock}
                    onChange={(e) => setSettings({ ...settings, allowNegativeStock: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
            </div>
          </div>

          {/* Language & Regional Preferences */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Globe className="w-4 h-4 text-[#1761A0]" />
              <div>
                <h3 className="font-bold text-sm text-slate-900">{t('settings.languagePreference')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('settings.languageHelp')}</p>
              </div>
            </div>

            <div className="pt-1">
              <LanguageSelector variant="settings" />
            </div>
          </div>

          {/* Security & 6-Digit PIN Protection */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#008A36]" />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">6-Digit Security PIN &amp; Screen Protection</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Fast login without passwords &amp; automatic screen lock after 5 minutes of inactivity.
                  </p>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  hasPin
                    ? 'bg-[#E8F7ED] text-[#006B2B] border border-[#B8E6C7]'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                {hasPin ? 'PIN Active' : 'Not Configured'}
              </span>
            </div>

            <div className="pt-1 max-w-lg space-y-3">
              {pinMessage && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold ${
                    pinMessage.type === 'success'
                      ? 'bg-[#E8F7ED] border border-[#B8E6C7] text-[#006B2B]'
                      : 'bg-[#FFF0F0] border border-[#FFCCD2] text-[#B80012]'
                  }`}
                >
                  {pinMessage.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {hasPin ? 'New 6-Digit PIN' : 'Enter 6-Digit PIN'}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full px-3 py-2 text-sm tracking-widest border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2878CE]/20 focus:border-[#2878CE]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Confirm 6-Digit PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full px-3 py-2 text-sm tracking-widest border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2878CE]/20 focus:border-[#2878CE]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSavePin}
                  disabled={savingPin || pinInput.length !== 6 || pinConfirm.length !== 6}
                  className="px-4 py-2 bg-[#173653] hover:bg-[#102A43] disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {savingPin ? 'Saving PIN...' : hasPin ? 'Update 6-Digit PIN' : 'Create 6-Digit PIN'}
                </button>
                <span className="text-[11px] text-slate-400">
                  Screens will auto-lock after 5 min of inactivity.
                </span>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              Changes apply instantly across your tenant profile and invoice templates.
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-slate-900 text-white font-semibold text-xs rounded-xl hover:bg-slate-800 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {saving ? t('common.saving') : t('settings.saveSettings')}
            </button>
          </div>
        </form>
      )}
    </ModulePageShell>
  );
}
