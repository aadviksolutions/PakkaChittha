'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { ShoppingBag, Plus, Minus, CheckCircle2, UtensilsCrossed } from 'lucide-react';

export default function PublicQrTableMenuPage() {
  const params = useParams();
  const token = String(params?.token || '');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [cart, setCart] = useState<Array<{ menuItemId: string; name: string; unitPrice: number; quantity: number }>>([]);
  const [guestName, setGuestName] = useState('');
  const [guestMobile, setGuestMobile] = useState('');
  const [placedOrder, setPlacedOrder] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/restaurant/qr/${token}`)
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) setError(json.error || 'Menu unavailable');
        else setData(json);
      })
      .catch(() => setError('Unable to load menu'));
  }, [token]);

  const addToCart = (item: any) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.menuItemId === item.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { menuItemId: item.id, name: item.name, unitPrice: item.sellingPrice, quantity: 1 }];
    });
  };

  const placeQrOrder = async () => {
    if (cart.length === 0) return;
    if (data?.config?.qrRequireLogin && (!guestName.trim() || !guestMobile.trim())) {
      alert('Please enter your name and mobile number to order.');
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch(`/api/restaurant/qr/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: guestName || undefined,
          customerMobile: guestMobile || undefined,
          items: cart,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Order failed');
      setPlacedOrder(json.order);
      setCart([]);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-sm w-full text-center space-y-2">
          <UtensilsCrossed className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#173653] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (placedOrder) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-emerald-200 p-6 max-w-md w-full text-center space-y-3 shadow-sm">
          <CheckCircle2 className="w-12 h-12 text-[#008A36] mx-auto" />
          <h1 className="text-lg font-bold text-[#071D35]">Order Sent to Kitchen!</h1>
          <p className="text-xs text-slate-600">
            Order <strong>#{placedOrder.orderNumber}</strong> for <strong>Table {data.table.tableNumber}</strong> is being prepared.
          </p>
          <p className="text-base font-bold text-[#008A36]">Total: ₹{placedOrder.total}</p>
          <button
            type="button"
            onClick={() => setPlacedOrder(null)}
            className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer"
          >
            Order More Items
          </button>
        </div>
      </div>
    );
  }

  const totalCartAmount = cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0);
  const visibleItems = (data.items || []).filter((i: any) => selectedCat === 'ALL' || i.categoryId === selectedCat);

  return (
    <div className="min-h-screen bg-[#F4F7FB] pb-28">
      <header className="bg-[#173653] text-white p-4 sticky top-0 z-20">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold">{data.restaurant.name}</h1>
            <p className="text-xs text-slate-300">Table {data.table.tableNumber} • {data.table.floorName}</p>
          </div>
          <span className="text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-full">
            Digital Menu
          </span>
        </div>
      </header>

      <div className="max-w-2xl mx-auto p-4 space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCat('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
              selectedCat === 'ALL' ? 'bg-[#173653] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            All
          </button>
          {(data.categories || []).map((c: any) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCat(c.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
                selectedCat === c.id ? 'bg-[#173653] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {visibleItems.map((item: any) => {
            const inCart = cart.find((c) => c.menuItemId === item.id);
            return (
              <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    item.dietaryType === 'VEG' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}>
                    {item.dietaryType}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">{item.name}</h3>
                  {item.description && <p className="text-xs text-slate-500">{item.description}</p>}
                  <p className="text-xs font-bold text-[#008A36] mt-1">₹{item.sellingPrice}</p>
                </div>

                {data.config.qrOrderingEnabled && (
                  inCart ? (
                    <div className="inline-flex items-center gap-2 bg-slate-100 rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((c) => (c.menuItemId === item.id ? { ...c, quantity: c.quantity - 1 } : c)).filter((c) => c.quantity > 0)
                          )
                        }
                        className="p-1.5 bg-white rounded-lg cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-bold px-1">{inCart.quantity}</span>
                      <button type="button" onClick={() => addToCart(item)} className="p-1.5 bg-white rounded-lg cursor-pointer">
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addToCart(item)}
                      className="px-3.5 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer"
                    >
                      + Add
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
      </div>

      {cart.length > 0 && data.config.qrOrderingEnabled && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-3 shadow-lg">
          <div className="max-w-2xl mx-auto space-y-2">
            {data.config.qrRequireLogin && (
              <div className="grid grid-cols-2 gap-2">
                <input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Your Name *" className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs" />
                <input value={guestMobile} onChange={(e) => setGuestMobile(e.target.value)} placeholder="Mobile *" className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs" />
              </div>
            )}
            <button
              type="button"
              disabled={submitting}
              onClick={placeQrOrder}
              className="w-full py-3 rounded-xl bg-[#008A36] text-white text-xs font-bold flex items-center justify-between px-4 cursor-pointer"
            >
              <span>{cart.reduce((s, c) => s + c.quantity, 0)} Items • ₹{totalCartAmount}</span>
              <span>{submitting ? 'Placing Order...' : 'Place Order to Kitchen →'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
