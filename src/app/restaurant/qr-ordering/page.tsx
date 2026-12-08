'use client';

import React, { useState, useEffect, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Settings,
  Save,
  Printer,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';

export default function RestaurantQrOrderingPage() {
  const toast = useToast();
  const [config, setConfig] = useState<any>(null);
  const [stations, setStations] = useState<any[]>([]);
  const [tables, setTables] = useState<any[]>([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [newStationName, setNewStationName] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cfgRes, tblRes] = await Promise.all([
        fetch('/api/restaurant/config', { cache: 'no-store' }),
        fetch('/api/restaurant/tables', { cache: 'no-store' }),
      ]);
      const [cJson, tJson] = await Promise.all([cfgRes.json(), tblRes.json()]);
      if (cJson.success) {
        setConfig(cJson.config);
        setStations(cJson.stations || []);
      }
      if (tJson.success) {
        const tbls = tJson.tables || [];
        setTables(tbls);
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const imgs: Record<string, string> = {};
        for (const t of tbls) {
          if (t.qrToken) {
            imgs[t.id] = await QRCode.toDataURL(`${origin}/qr/${t.qrToken}`, { width: 200, margin: 1 });
          }
        }
        setQrImages(imgs);
      }
    } catch {
      toast.error('Failed to load QR & Tax settings');
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    try {
      setSaving(true);
      const res = await fetch('/api/restaurant/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save');
      toast.success('Restaurant Tax & QR Ordering settings saved!');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddStation = async () => {
    if (!newStationName.trim()) return;
    const res = await fetch('/api/restaurant/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stationAction: 'CREATE', stationName: newStationName }),
    });
    if (res.ok) {
      setNewStationName('');
      toast.success('Kitchen station added');
      loadData();
    }
  };

  return (
    <RestaurantGuard>
      <div className="space-y-6">
        {/* Tax, Service Charge & QR Ordering Configuration */}
        {config && (
          <form onSubmit={handleSaveConfig} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h1 className="text-lg font-bold text-[#071D35]">QR Table Ordering, Tax &amp; Kitchen Settings</h1>
                <p className="text-xs text-slate-500">Taxes and service charges apply ONLY when explicitly enabled below.</p>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#173653] hover:bg-[#071D35] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              {/* Tax & Billing Rules */}
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <h3 className="font-bold text-slate-900">Configurable Billing &amp; Tax Rules</h3>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-medium text-slate-700">Enable Restaurant GST on Orders</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config.enableGst)}
                    onChange={(e) => setConfig({ ...config, enableGst: e.target.checked })}
                    className="w-4 h-4"
                  />
                </label>
                {config.enableGst && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Default GST Rate (%)</label>
                      <input
                        type="number"
                        value={config.defaultGstRate}
                        onChange={(e) => setConfig({ ...config, defaultGstRate: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                    <label className="flex items-center gap-2 pt-5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(config.isTaxInclusive)}
                        onChange={(e) => setConfig({ ...config, isTaxInclusive: e.target.checked })}
                      />
                      <span>Menu Prices Tax-Inclusive</span>
                    </label>
                  </div>
                )}

                <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-slate-200">
                  <span className="font-medium text-slate-700">Enable Dine-In Service Charge</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config.enableServiceCharge)}
                    onChange={(e) => setConfig({ ...config, enableServiceCharge: e.target.checked })}
                    className="w-4 h-4"
                  />
                </label>
                {config.enableServiceCharge && (
                  <input
                    type="number"
                    value={config.serviceChargePercent}
                    onChange={(e) => setConfig({ ...config, serviceChargePercent: Number(e.target.value) })}
                    placeholder="Service Charge %"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                )}

                <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-slate-200">
                  <span className="font-medium text-slate-700">Enable Takeaway / Delivery Packaging Charge</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config.enablePackagingCharge)}
                    onChange={(e) => setConfig({ ...config, enablePackagingCharge: e.target.checked })}
                    className="w-4 h-4"
                  />
                </label>
                {config.enablePackagingCharge && (
                  <input
                    type="number"
                    value={config.defaultPackagingCharge}
                    onChange={(e) => setConfig({ ...config, defaultPackagingCharge: Number(e.target.value) })}
                    placeholder="Packaging Charge ₹"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                )}
              </div>

              {/* QR Self-Ordering Controls */}
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <h3 className="font-bold text-slate-900">QR Self-Ordering Controls</h3>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-medium text-slate-700">Allow Guests to Place QR Orders</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config.qrOrderingEnabled)}
                    onChange={(e) => setConfig({ ...config, qrOrderingEnabled: e.target.checked })}
                    className="w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-medium text-slate-700">Digital Menu Visible via QR</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config.qrMenuVisible)}
                    onChange={(e) => setConfig({ ...config, qrMenuVisible: e.target.checked })}
                    className="w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-medium text-slate-700">Require Guest Name / Phone</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config.qrRequireLogin)}
                    onChange={(e) => setConfig({ ...config, qrRequireLogin: e.target.checked })}
                    className="w-4 h-4"
                  />
                </label>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">QR Payment Mode</label>
                  <select
                    value={config.qrPaymentMode}
                    onChange={(e) => setConfig({ ...config, qrPaymentMode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold"
                  >
                    <option value="PAY_AFTER_SERVICE">Pay After Service (Postpaid Table)</option>
                    <option value="PAY_AT_COUNTER">Pay at Counter</option>
                    <option value="ONLINE_PAYMENT">Online / UPI Payment</option>
                  </select>
                </div>

                {/* Kitchen Stations */}
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <p className="font-bold text-slate-800">Kitchen Stations ({stations.length})</p>
                  <div className="flex flex-wrap gap-1.5">
                    {stations.map((s) => (
                      <span key={s.id} className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold">
                        {s.name}
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newStationName}
                      onChange={(e) => setNewStationName(e.target.value)}
                      placeholder="New station (e.g. Tandoor, Bar)"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    />
                    <button type="button" onClick={handleAddStation} className="px-3 py-1.5 rounded-lg bg-[#173653] text-white font-semibold cursor-pointer">
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Table QR Cards */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#071D35]">Table QR Codes ({tables.length})</h2>
              <p className="text-xs text-slate-500">Print and place these QR tent cards on each dining table</p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print All QR Cards</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {tables.map((t) => (
              <div key={t.id} className="rounded-2xl border border-slate-200 p-4 text-center space-y-2.5 bg-slate-50/50">
                <p className="text-sm font-bold text-[#071D35]">Table {t.tableNumber}</p>
                <p className="text-[11px] text-slate-500">{t.floor?.name || 'Main Dining'} • {t.capacity} Seats</p>
                {qrImages[t.id] && (
                  <img src={qrImages[t.id]} alt={`QR Table ${t.tableNumber}`} className="w-36 h-36 mx-auto rounded-xl border border-slate-200 bg-white p-2" />
                )}
                <a
                  href={`/qr/${t.qrToken}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2878CE] hover:underline print:hidden"
                >
                  <span>Open Guest Menu</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ))}
            {tables.length === 0 && (
              <p className="col-span-full text-xs text-slate-400 py-8 text-center">Create tables in Table Management to generate QR codes.</p>
            )}
          </div>
        </div>
      </div>
    </RestaurantGuard>
  );
}
