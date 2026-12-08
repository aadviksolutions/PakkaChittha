'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ChefHat,
  Clock,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Flame,
  Printer,
} from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n/context';

export default function RestaurantKdsPage() {
  const toast = useToast();
  const { locale } = useTranslation();
  const isHi = locale === 'hi';
  const [stations, setStations] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedStation, setSelectedStation] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [nowTick, setNowTick] = useState(Date.now());

  const loadKds = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/restaurant/kds?stationId=${selectedStation}`, { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setStations(json.stations || []);
        setOrders(json.orders || []);
      }
    } catch {
      toast.error(isHi ? 'किचन डिस्प्ले लोड करने में त्रुटि' : 'Failed to load Kitchen Display');
    } finally {
      setLoading(false);
    }
  }, [selectedStation, toast]);

  useEffect(() => {
    loadKds();
    const poll = setInterval(loadKds, 8000);
    const timer = setInterval(() => setNowTick(Date.now()), 10000);
    return () => {
      clearInterval(poll);
      clearInterval(timer);
    };
  }, [loadKds]);

  const updateOrderStatus = async (orderId: string, status: string) => {
    try {
      const res = await fetch('/api/restaurant/kds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, status }),
      });
      if (res.ok) {
        toast.success(`Order moved to ${status}`);
        loadKds();
      }
    } catch {}
  };

  const updateItemKotStatus = async (orderItemId: string, kotStatus: string) => {
    try {
      const res = await fetch('/api/restaurant/kds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderItemId, kotStatus }),
      });
      if (res.ok) loadKds();
    } catch {}
  };

  const togglePriority = async (orderId: string) => {
    await fetch('/api/restaurant/kds', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'TOGGLE_PRIORITY', orderId }),
    });
    loadKds();
  };

  return (
    <RestaurantGuard>
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#173653] text-white flex items-center justify-center">
              <ChefHat className="w-4 h-4 text-emerald-300" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#071D35]">{isHi ? 'किचन डिस्प्ले सिस्टम (KDS)' : 'Kitchen Display System (KDS)'}</h1>
              <p className="text-xs text-slate-500">{isHi ? 'लाइव KOT टिकट • स्टेशन रूटिंग • तैयारी टाइमर और विलंब अलर्ट' : 'Live KOT tickets • Station routing • Preparation timers & delayed order alerts'}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedStation}
              onChange={(e) => setSelectedStation(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
            >
              <option value="ALL">{isHi ? 'सभी किचन स्टेशन' : 'All Kitchen Stations'}</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={loadKds}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-slate-800">{isHi ? 'सब तैयार है!' : 'All Caught Up!'}</p>
            <p className="text-xs text-slate-500">{isHi ? 'अभी कोई लंबित किचन ऑर्डर नहीं है।' : 'No pending kitchen orders right now.'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {orders.map((ord) => {
              const elapsedMin = Math.floor((nowTick - new Date(ord.createdAt).getTime()) / 60000);
              const isDelayed = elapsedMin >= 15;

              return (
                <div
                  key={ord.id}
                  className={`bg-white rounded-2xl border-2 overflow-hidden flex flex-col justify-between shadow-xs ${
                    ord.isPriority
                      ? 'border-amber-500'
                      : isDelayed
                      ? 'border-rose-500'
                      : 'border-slate-200'
                  }`}
                >
                  <div>
                    {/* Ticket Header */}
                    <div className={`px-4 py-3 flex items-center justify-between text-white ${
                      isDelayed ? 'bg-rose-700' : ord.isPriority ? 'bg-amber-600' : 'bg-[#173653]'
                    }`}>
                      <div>
                        <p className="text-xs font-bold">{ord.orderNumber} {ord.table ? `• Table ${ord.table.tableNumber}` : `• ${ord.orderType}`}</p>
                        <p className="text-[10px] opacity-90">{ord.status} {ord.isQrOrder ? '• QR Self-Order' : ''}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-bold bg-black/20 px-2 py-0.5 rounded">
                          <Clock className="w-3 h-3" /> {elapsedMin}m
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePriority(ord.id)}
                          title="Toggle Priority"
                          className={`p-1 rounded cursor-pointer ${ord.isPriority ? 'bg-white text-amber-600' : 'bg-white/10 text-white'}`}
                        >
                          <Flame className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isDelayed && (
                      <div className="px-4 py-1.5 bg-rose-50 border-b border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{isHi ? `विलंबित ऑर्डर (${elapsedMin} मिनट हो गए)` : `Delayed Order (${elapsedMin} mins elapsed)`}</span>
                      </div>
                    )}

                    {/* Ticket Items */}
                    <div className="p-3.5 space-y-2">
                      {ord.items.map((it: any) => (
                        <div key={it.id} className="p-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900">
                              {it.quantity}x {it.name} {it.variantName ? `(${it.variantName})` : ''}
                            </p>
                            {it.specialInstructions && (
                              <p className="text-[10.5px] text-amber-700 font-medium">Note: {it.specialInstructions}</p>
                            )}
                            {it.kitchenStation?.name && (
                              <span className="text-[10px] text-slate-500">{it.kitchenStation.name}</span>
                            )}
                          </div>
                          <select
                            value={it.kotStatus}
                            onChange={(e) => updateItemKotStatus(it.id, e.target.value)}
                            className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                          >
                            <option value="PENDING">{isHi ? 'लंबित' : 'Pending'}</option>
                            <option value="PREPARING">{isHi ? 'बन रहा है' : 'Preparing'}</option>
                            <option value="READY">{isHi ? 'तैयार' : 'Ready'}</option>
                            <option value="SERVED">{isHi ? 'परोसा गया' : 'Served'}</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Ticket Actions */}
                  <div className="p-3 border-t border-slate-100 bg-slate-50 grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, 'PREPARING')}
                      className="py-2 rounded-lg bg-[#2878CE] text-white cursor-pointer"
                    >
                      {isHi ? 'बन रहा है' : 'Preparing'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, 'READY')}
                      className="py-2 rounded-lg bg-[#008A36] text-white cursor-pointer"
                    >
                      {isHi ? 'तैयार करें' : 'Mark Ready'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, 'SERVED')}
                      className="py-2 rounded-lg bg-[#173653] text-white cursor-pointer"
                    >
                      {isHi ? 'परोसा गया' : 'Served'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </RestaurantGuard>
  );
}
