'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ModulePageShell } from '@/components/shared/ModulePageShell';
import {
  Printer,
  Bluetooth,
  BluetoothConnected,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Check,
  Save,
  Upload,
  Trash2,
  Sparkles,
  FileText,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/i18n/context';
import {
  PaperWidth,
  PrinterConfig,
  getSavedPrinterConfig,
  savePrinterConfig,
  isWebBluetoothSupported,
  bluetoothPrinter,
  buildTestReceiptBytes,
} from '@/lib/printer/bluetoothPrinter';

export default function PrinterSettingsPage() {
  const toast = useToast();
  const { activeBusiness } = useAuth();
  const { locale } = useTranslation();
  const isHi = locale === 'hi';
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [supported, setSupported] = useState(true);
  const [config, setConfig] = useState<PrinterConfig>(getSavedPrinterConfig());
  const [isConnected, setIsConnected] = useState(false);
  const [connectedName, setConnectedName] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setSupported(isWebBluetoothSupported());
    const initial = getSavedPrinterConfig();
    // Pre-populate empty fields from activeBusiness profile on first visit
    const hydrated: PrinterConfig = {
      ...initial,
      customBusinessName: initial.customBusinessName || activeBusiness?.name || '',
      gstin: initial.gstin || activeBusiness?.gstin || '',
      logoUrl: initial.logoUrl || activeBusiness?.logoUrl || '',
    };
    setConfig(hydrated);
    setIsConnected(bluetoothPrinter.isConnected);
    setConnectedName(bluetoothPrinter.connectedDeviceName || initial.deviceName || null);
  }, [activeBusiness]);

  const updateField = <K extends keyof PrinterConfig>(key: K, value: PrinterConfig[K]) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      savePrinterConfig(next);
      return next;
    });
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = savePrinterConfig(config);
    setConfig(saved);
    toast.success(isHi ? 'थर्मल प्रिंटर सेटिंग्स सहेजी गईं!' : 'Thermal printer receipt settings saved!');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      toast.error(isHi ? 'लोगो फ़ाइल 500KB से कम होनी चाहिए' : 'Logo image must be under 500KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateField('logoUrl', reader.result);
        updateField('printLogo', true);
        toast.success(isHi ? 'लोगो अपलोड हो गया' : 'Receipt logo updated');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await bluetoothPrinter.connect(() => {
        setIsConnected(false);
        setConnectedName(null);
        toast.info(isHi ? 'ब्लूटूथ प्रिंटर डिस्कनेक्ट हो गया।' : 'Bluetooth printer disconnected.');
      });

      setIsConnected(true);
      setConnectedName(res.deviceName);
      const updated = savePrinterConfig({ deviceName: res.deviceName, deviceId: res.deviceId });
      setConfig(updated);
      toast.success(`${isHi ? 'कनेक्ट हुआ:' : 'Connected to'} ${res.deviceName}!`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to connect Bluetooth printer.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await bluetoothPrinter.disconnect();
      setIsConnected(false);
      setConnectedName(null);
      toast.info(isHi ? 'प्रिंटर डिस्कनेक्ट हुआ।' : 'Printer disconnected.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error disconnecting.');
    }
  };

  const handleWidthChange = (paperWidth: PaperWidth) => {
    updateField('paperWidth', paperWidth);
    toast.success(`${isHi ? 'पेपर साइज सेट हुआ:' : 'Paper size set to'} ${paperWidth}.`);
  };

  const handleTestPrint = async () => {
    setTesting(true);
    try {
      const bizName = config.customBusinessName?.trim() || activeBusiness?.name || 'PakkaChittha Store';
      const testBytes = buildTestReceiptBytes(bizName, config.paperWidth, config);

      if (bluetoothPrinter.isConnected) {
        await bluetoothPrinter.sendRaw(testBytes);
        toast.success(isHi ? 'टेस्ट रसीद ब्लूटूथ प्रिंटर पर भेजी गई!' : 'Test receipt sent to Bluetooth printer!');
      } else {
        toast.info(isHi ? 'ब्लूटूथ प्रिंटर कनेक्ट नहीं है। सिस्टम प्रिंट प्रीव्यू खुल रहा है।' : 'Bluetooth printer not connected. Opening system thermal print preview.');
        window.print();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to print test receipt.');
    } finally {
      setTesting(false);
    }
  };

  const displayName = config.customBusinessName?.trim() || activeBusiness?.name || 'PakkaChittha Store';
  const effectiveLogo = config.logoUrl || activeBusiness?.logoUrl || '';
  const displayGstin = config.gstin?.trim() || activeBusiness?.gstin || '';

  return (
    <ModulePageShell
      title={isHi ? 'थर्मल प्रिंटर व रसीद कस्टमाइजेशन' : 'Thermal Printer & Receipt Customization'}
      description={
        isHi
          ? '58mm / 80mm थर्मल प्रिंटर, लोगो, व्यापार नाम, GSTIN, FSSAI, पता, फ़ोन और रसीद लेआउट कस्टमाइज़ करें।'
          : 'Configure Bluetooth thermal printers (58 mm / 80 mm) and fully customize your receipt logo, name, GST, FSSAI, address & footer.'
      }
      targetPhase="All Subscription Plans"
    >
      <div className="space-y-6 max-w-6xl">
        {/* Navigation Tabs */}
        <div className="print:hidden flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <Link
            href="/settings"
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            ← {isHi ? 'बिजनेस प्रोफ़ाइल' : 'Business Profile'}
          </Link>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            {isHi ? 'थर्मल व ब्लूटूथ प्रिंटर' : 'Thermal & Bluetooth Printer'}
          </span>
        </div>

        {/* 1. Bluetooth Connection Card */}
        <div className="print:hidden bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
                  isConnected
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                    : 'bg-slate-100 border-slate-200 text-slate-500'
                }`}
              >
                {isConnected ? (
                  <BluetoothConnected className="w-6 h-6 animate-pulse" />
                ) : (
                  <Bluetooth className="w-6 h-6" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-slate-900">
                    {isHi ? 'ब्लूटूथ थर्मल प्रिंटर' : 'Bluetooth Thermal Printer'}
                  </h2>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isConnected
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-100 border-slate-200 text-slate-600'
                    }`}
                  >
                    {isConnected ? (isHi ? 'ऑनलाइन / कनेक्टेड' : 'ONLINE / CONNECTED') : (isHi ? 'कनेक्ट नहीं है' : 'NOT CONNECTED')}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isHi
                    ? 'Chrome, Edge और Android पर वायरलेस ESC/POS रसीद प्रिंटर कनेक्ट करें।'
                    : 'Connect wireless Bluetooth ESC/POS receipt printers on Chrome, Edge, and Android devices.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isConnected ? (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="px-4 py-2 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  {isHi ? 'डिस्कनेक्ट करें' : 'Disconnect'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={connecting}
                  onClick={handleConnect}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-[#173653] rounded-xl hover:bg-[#071D35] disabled:opacity-50 transition-all shadow-xs cursor-pointer"
                >
                  <Bluetooth className="w-3.5 h-3.5" />
                  <span>{connecting ? (isHi ? 'खोज रहे हैं...' : 'Searching...') : (isHi ? 'प्रिंटर स्कैन व कनेक्ट करें' : 'Scan & Connect Printer')}</span>
                </button>
              )}
            </div>
          </div>

          {connectedName && (
            <div className="mt-4 p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {isHi ? 'पेयर्ड डिवाइस:' : 'Paired Device:'} <strong>{connectedName}</strong>
                </span>
              </div>
              <span className="text-[11px] font-mono text-emerald-700">ESC/POS Active</span>
            </div>
          )}

          {!supported && (
            <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>{isHi ? 'Web Bluetooth सूचना:' : 'Web Bluetooth Notice:'}</strong>{' '}
                {isHi
                  ? 'डायरेक्ट ब्लूटूथ प्रिंटिंग Chrome/Edge या Android Chrome पर उपलब्ध है। USB/Wi-Fi प्रिंटर के लिए System Print का उपयोग करें।'
                  : 'Direct Bluetooth printing requires Chrome, Edge, or Chrome on Android. USB/Wi-Fi printers work on all browsers via System Print.'}
              </div>
            </div>
          )}
        </div>

        {/* 2. Full Receipt Customization + Live Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Customization Form (7 cols) */}
          <form onSubmit={handleSaveSettings} className="print:hidden lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#173653]" />
                  <span>{isHi ? 'प्रिंट लेआउट व ब्रांडिंग कस्टमाइजेशन' : 'Receipt Branding & Print Customization'}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isHi ? 'बिल और रसीद पर छपने वाली सभी जानकारी यहाँ से नियंत्रित करें।' : 'Customize every field printed on your thermal bills and POS receipts.'}
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008A36] hover:bg-[#006B2B] text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isHi ? 'सेटिंग्स सहेजें' : 'Save Settings'}</span>
              </button>
            </div>

            {/* Paper Size & Copies */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => handleWidthChange('58mm')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  config.paperWidth === '58mm'
                    ? 'border-[#173653] bg-[#173653] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black">58 mm (2&quot;)</span>
                  {config.paperWidth === '58mm' && <Check className="w-4 h-4" />}
                </div>
                <p className={`text-[10.5px] mt-0.5 ${config.paperWidth === '58mm' ? 'text-slate-300' : 'text-slate-500'}`}>
                  32 chars/line
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleWidthChange('80mm')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  config.paperWidth === '80mm'
                    ? 'border-[#173653] bg-[#173653] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black">80 mm (3&quot;)</span>
                  {config.paperWidth === '80mm' && <Check className="w-4 h-4" />}
                </div>
                <p className={`text-[10.5px] mt-0.5 ${config.paperWidth === '80mm' ? 'text-slate-300' : 'text-slate-500'}`}>
                  48 chars/line
                </p>
              </button>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  {isHi ? 'प्रिंट कॉपियाँ' : 'Print Copies'}
                </label>
                <select
                  value={config.copies || 1}
                  onChange={(e) => updateField('copies', Number(e.target.value))}
                  className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value={1}>1 {isHi ? 'कॉपी' : 'Copy'}</option>
                  <option value={2}>2 {isHi ? 'कॉपियाँ' : 'Copies'}</option>
                  <option value={3}>3 {isHi ? 'कॉपियाँ' : 'Copies'}</option>
                </select>
              </div>
            </div>

            {/* Logo Upload & Toggle */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.printLogo}
                    onChange={(e) => updateField('printLogo', e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                  <span>{isHi ? 'रसीद के ऊपर लोगो प्रिंट करें' : 'Print Business Logo on Receipt'}</span>
                </label>
                <div className="flex items-center gap-2">
                  <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isHi ? 'लोगो अपलोड' : 'Upload Logo'}</span>
                  </button>
                  {config.logoUrl && (
                    <button
                      type="button"
                      onClick={() => updateField('logoUrl', '')}
                      className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 cursor-pointer"
                      title={isHi ? 'लोगो हटाएं' : 'Remove Logo'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Header Text Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">
                  {isHi ? 'दुकान / रेस्टोरेंट का नाम (Print Name)' : 'Business / Restaurant Print Name'}
                </label>
                <input
                  value={config.customBusinessName || ''}
                  onChange={(e) => updateField('customBusinessName', e.target.value)}
                  placeholder={activeBusiness?.name || 'e.g. PakkaChittha Kitchen'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {isHi ? 'टैगलाइन / उपशीर्षक' : 'Tagline / Subtitle'}
                </label>
                <input
                  value={config.tagline || ''}
                  onChange={(e) => updateField('tagline', e.target.value)}
                  placeholder={isHi ? 'जैसे: शुद्ध शाकाहारी रेस्टोरेंट' : 'e.g. Pure Veg Family Restaurant'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {isHi ? 'हेडर नोट (जैसे: Tax Invoice)' : 'Header Note (e.g. Tax Invoice)'}
                </label>
                <input
                  value={config.headerNote || ''}
                  onChange={(e) => updateField('headerNote', e.target.value)}
                  placeholder="e.g. TAX INVOICE / CASH MEMO"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">{isHi ? 'पूरा पता (Address)' : 'Full Address'}</label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showAddress}
                      onChange={(e) => updateField('showAddress', e.target.checked)}
                    />
                    <span>{isHi ? 'दिखाएं' : 'Show'}</span>
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={config.address || ''}
                  onChange={(e) => updateField('address', e.target.value)}
                  placeholder={isHi ? 'दुकान नं., रोड, शहर, पिनकोड...' : 'Shop No., Main Road, City, PIN...'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">{isHi ? 'संपर्क नंबर (Contact No.)' : 'Contact Number(s)'}</label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showPhone}
                      onChange={(e) => updateField('showPhone', e.target.checked)}
                    />
                    <span>{isHi ? 'दिखाएं' : 'Show'}</span>
                  </label>
                </div>
                <input
                  value={config.phone || ''}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">GSTIN</label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showGstin}
                      onChange={(e) => updateField('showGstin', e.target.checked)}
                    />
                    <span>{isHi ? 'दिखाएं' : 'Show'}</span>
                  </label>
                </div>
                <input
                  value={config.gstin || ''}
                  onChange={(e) => updateField('gstin', e.target.value.toUpperCase())}
                  placeholder="27AABCU9603R1ZM"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">{isHi ? 'FSSAI लाइसेंस नंबर' : 'FSSAI License No.'}</label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showFssai}
                      onChange={(e) => updateField('showFssai', e.target.checked)}
                    />
                    <span>{isHi ? 'दिखाएं' : 'Show'}</span>
                  </label>
                </div>
                <input
                  value={config.fssaiNumber || ''}
                  onChange={(e) => updateField('fssaiNumber', e.target.value)}
                  placeholder="e.g. 11523001000123"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {isHi ? 'वेबसाइट / ईमेल' : 'Website / Email'}
                </label>
                <input
                  value={config.websiteOrEmail || ''}
                  onChange={(e) => updateField('websiteOrEmail', e.target.value)}
                  placeholder="www.yourbusiness.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">{isHi ? 'UPI ID (QR कोड के लिए)' : 'UPI ID (for Bill QR)'}</label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.printQr}
                      onChange={(e) => updateField('printQr', e.target.checked)}
                    />
                    <span>{isHi ? 'QR दिखाएं' : 'Show QR'}</span>
                  </label>
                </div>
                <input
                  value={config.upiId || ''}
                  onChange={(e) => updateField('upiId', e.target.value)}
                  placeholder="yourshop@upi"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {isHi ? 'फुटर संदेश (Footer Message)' : 'Footer Message'}
                </label>
                <input
                  value={config.footerText || ''}
                  onChange={(e) => updateField('footerText', e.target.value)}
                  placeholder="Thank you! Visit again."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
            </div>

            {/* Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <label className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200/80 rounded-xl cursor-pointer text-xs">
                <span className="font-bold text-slate-800">{isHi ? 'CGST / SGST विवरण दिखाएं' : 'Show CGST / SGST Breakdown'}</span>
                <input
                  type="checkbox"
                  checked={config.showTaxBreakdown}
                  onChange={(e) => updateField('showTaxBreakdown', e.target.checked)}
                  className="w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200/80 rounded-xl cursor-pointer text-xs">
                <span className="font-bold text-slate-800">{isHi ? 'ऑटो पेपर कट (Auto Cut)' : 'Automatic Paper Cut'}</span>
                <input
                  type="checkbox"
                  checked={config.autoCut}
                  onChange={(e) => updateField('autoCut', e.target.checked)}
                  className="w-4 h-4"
                />
              </label>
            </div>

            {/* Test Print Action */}
            <div className="pt-2">
              <button
                type="button"
                disabled={testing}
                onClick={handleTestPrint}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-slate-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl transition-colors shadow-2xs cursor-pointer"
              >
                <Printer className="w-4 h-4 text-emerald-700" />
                <span>
                  {testing
                    ? (isHi ? 'टेस्ट रसीद प्रिंट हो रही है...' : 'Printing Test Receipt...')
                    : (isHi ? `टेस्ट रसीद प्रिंट करें (${config.paperWidth})` : `Print Test Receipt (${config.paperWidth})`)}
                </span>
              </button>
            </div>
          </form>

          {/* Right: Real-time Receipt Preview Column (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs flex flex-col items-center lg:sticky lg:top-20">
            <div className="print:hidden w-full flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                {isHi ? 'लाइव रसीद प्रीव्यू' : 'Live Receipt Preview'}
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-md text-slate-600">
                {config.paperWidth} • {config.copies || 1}x
              </span>
            </div>

            {/* Thermal paper simulator (also used for System Print) */}
            <div
              className={`bg-amber-50/30 print:bg-white border border-dashed border-slate-300 print:border-0 p-4 font-mono text-[11px] text-slate-800 shadow-inner print:shadow-none rounded-sm transition-all ${
                config.paperWidth === '58mm' ? 'w-64 max-w-[260px]' : 'w-80 max-w-[340px]'
              }`}
            >
              {/* Header */}
              <div className="text-center space-y-0.5 pb-2 border-b border-dashed border-slate-400">
                {config.printLogo && effectiveLogo && (
                  <img
                    src={effectiveLogo}
                    alt={displayName}
                    className="h-10 w-auto mx-auto mb-1 object-contain grayscale contrast-125"
                  />
                )}
                <div className="font-black text-sm uppercase leading-tight">{displayName}</div>
                {config.tagline?.trim() && (
                  <div className="text-[10px] text-slate-600">{config.tagline.trim()}</div>
                )}
                {config.showAddress && config.address?.trim() && (
                  <div className="text-[10px] text-slate-600 whitespace-pre-line">{config.address.trim()}</div>
                )}
                {config.showPhone && config.phone?.trim() && (
                  <div className="text-[10px] text-slate-600">Tel: {config.phone.trim()}</div>
                )}
                {config.showGstin && displayGstin && (
                  <div className="text-[10px] font-bold text-slate-800">GSTIN: {displayGstin}</div>
                )}
                {config.showFssai && config.fssaiNumber?.trim() && (
                  <div className="text-[10px] font-semibold text-slate-700">FSSAI: {config.fssaiNumber.trim()}</div>
                )}
                {config.headerNote?.trim() && (
                  <div className="text-[10px] font-bold uppercase tracking-wider pt-1 text-slate-800">
                    {config.headerNote.trim()}
                  </div>
                )}
              </div>

              {/* Meta */}
              <div className="py-2 border-b border-dashed border-slate-400 text-[10px] space-y-0.5">
                <div className="flex justify-between">
                  <span>Bill No: #INV-2026-0042</span>
                  <span>14:30 PM</span>
                </div>
                <div className="flex justify-between">
                  <span>Date: {new Date().toLocaleDateString('en-IN')}</span>
                  <span>Counter: 01</span>
                </div>
                <div>Customer: Walk-in Guest</div>
              </div>

              {/* Items Table */}
              <div className="py-2 border-b border-dashed border-slate-400 space-y-1">
                <div className="flex justify-between font-bold text-[10px] uppercase">
                  <span>Item</span>
                  <span>Amt</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span>1. Paneer Masala x 1</span>
                  <span>₹260.00</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span>2. Butter Naan x 3</span>
                  <span>₹150.00</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span>3. Masala Chai x 2</span>
                  <span>₹90.00</span>
                </div>
              </div>

              {/* Totals */}
              <div className="py-2 border-b border-dashed border-slate-400 text-[10px] space-y-0.5">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>₹500.00</span>
                </div>
                {config.showTaxBreakdown && (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>CGST (2.5%):</span>
                      <span>₹12.50</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>SGST (2.5%):</span>
                      <span>₹12.50</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between font-black text-xs pt-1 border-t border-dashed border-slate-400">
                  <span>GRAND TOTAL:</span>
                  <span>{config.showTaxBreakdown ? '₹525.00' : '₹500.00'}</span>
                </div>
              </div>

              {/* Footer */}
              <div className="pt-2 text-center text-[10px] text-slate-600 space-y-0.5">
                {config.footerText?.trim() && (
                  <div className="font-semibold text-slate-800">{config.footerText.trim()}</div>
                )}
                {config.websiteOrEmail?.trim() && (
                  <div className="text-[9.5px]">{config.websiteOrEmail.trim()}</div>
                )}
                {config.printQr && (
                  <div className="pt-1 text-[9px] font-semibold text-slate-700">
                    {config.upiId?.trim() ? `UPI: ${config.upiId.trim()} (Scan to Pay)` : 'UPI QR Scannable on Bill'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ModulePageShell>
  );
}
