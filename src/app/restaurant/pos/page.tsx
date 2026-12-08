'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  UtensilsCrossed,
  Search,
  Plus,
  Minus,
  Trash2,
  ChefHat,
  Receipt,
  Printer,
  MessageSquare,
  CheckCircle2,
  X,
  RefreshCw,
  CreditCard,
  Banknote,
  Smartphone,
  Clock,
  ArrowRightLeft,
} from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n/context';

interface MenuItem {
  id: string;
  name: string;
  shortCode: string | null;
  dietaryType: 'VEG' | 'NON_VEG' | 'EGG' | 'VEGAN';
  sellingPrice: number;
  taxRate: number;
  isAvailable: boolean;
  isOutOfStock: boolean;
  orderFrequency?: number;
  variants: Array<{ name: string; price: number }> | null;
  addons: Array<{ name: string; price: number }> | null;
  category: { id: string; name: string } | null;
  kitchenStationId: string | null;
}

interface CartItem {
  tempId: string;
  menuItemId: string;
  name: string;
  variantName: string | null;
  addons: Array<{ name: string; price: number }>;
  quantity: number;
  unitPrice: number;
  addonsTotal: number;
  taxRate: number;
  specialInstructions: string;
  kitchenStationId: string | null;
}

function DietaryDot({ type }: { type: string }) {
  const isVeg = type === 'VEG' || type === 'VEGAN';
  const isEgg = type === 'EGG';
  const border = isVeg ? 'border-emerald-600' : isEgg ? 'border-amber-500' : 'border-rose-600';
  const fill = isVeg ? 'bg-emerald-600' : isEgg ? 'bg-amber-500' : 'bg-rose-600';
  return (
    <span className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] border ${border} shrink-0`}>
      <span className={`w-1.5 h-1.5 rounded-full ${fill}`} />
    </span>
  );
}

export default function RestaurantPosPage() {
  const toast = useToast();
  const { locale } = useTranslation();
  const isHi = locale === 'hi';
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<any[]>([]);
  const [activeOrders, setActiveOrders] = useState<any[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [posTab, setPosTab] = useState<'MENU' | 'ACTIVE'>('MENU');
  const [searchQuery, setSearchQuery] = useState('');
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'ONLINE' | 'COUNTER'>('DINE_IN');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [guestCount, setGuestCount] = useState(2);
  const [discountAmount, setDiscountAmount] = useState<string>('0');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedRunningOrder, setSelectedRunningOrder] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Variant / Add-on Modal
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [chosenVariant, setChosenVariant] = useState<{ name: string; price: number } | null>(null);
  const [chosenAddons, setChosenAddons] = useState<Array<{ name: string; price: number }>>([]);
  const [itemNote, setItemNote] = useState('');

  // Settle / Payment Modal
  const [settlingOrder, setSettlingOrder] = useState<any | null>(null);
  const [paymentSplits, setPaymentSplits] = useState<Array<{ method: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'; amount: string; reference: string }>>([
    { method: 'CASH', amount: '', reference: '' },
  ]);

  const loadPosData = useCallback(async () => {
    try {
      setLoading(true);
      const [menuRes, tablesRes, ordersRes, cfgRes] = await Promise.all([
        fetch('/api/restaurant/menu', { cache: 'no-store' }),
        fetch('/api/restaurant/tables', { cache: 'no-store' }),
        fetch('/api/restaurant/orders?status=ACTIVE', { cache: 'no-store' }),
        fetch('/api/restaurant/config', { cache: 'no-store' }),
      ]);
      const [mJson, tJson, oJson, cJson] = await Promise.all([
        menuRes.json(),
        tablesRes.json(),
        ordersRes.json(),
        cfgRes.json(),
      ]);
      if (mJson.success) {
        setCategories(mJson.categories || []);
        setMenuItems(mJson.items || []);
      }
      if (tJson.success) setTables(tJson.tables || []);
      if (oJson.success) setActiveOrders(oJson.orders || []);
      if (cJson.success) setConfig(cJson.config);
    } catch {
      toast.error(isHi ? 'POS डेटा लोड करने में त्रुटि' : 'Failed to load POS data');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadPosData();
  }, [loadPosData]);

  const filteredMenu = menuItems.filter((item) => {
    if (selectedCat !== 'ALL' && item.category?.id !== selectedCat) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.shortCode && item.shortCode.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleAddItemClick = (item: MenuItem) => {
    if (!item.isAvailable || item.isOutOfStock) {
      toast.error(isHi ? `${item.name} अभी उपलब्ध नहीं है` : `${item.name} is currently out of stock`);
      return;
    }
    const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
    const hasAddons = Array.isArray(item.addons) && item.addons.length > 0;

    if (hasVariants || hasAddons) {
      setCustomizingItem(item);
      setChosenVariant(hasVariants ? item.variants![0] : null);
      setChosenAddons([]);
      setItemNote('');
      return;
    }

    pushToCart(item, null, [], '');
  };

  const pushToCart = (
    item: MenuItem,
    variant: { name: string; price: number } | null,
    addons: Array<{ name: string; price: number }>,
    note: string
  ) => {
    const unitPrice = variant ? Number(variant.price) : item.sellingPrice;
    const addonsTotal = addons.reduce((s, a) => s + Number(a.price), 0);

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (c) =>
          c.menuItemId === item.id &&
          c.variantName === (variant?.name || null) &&
          JSON.stringify(c.addons) === JSON.stringify(addons) &&
          c.specialInstructions === note
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = { ...copy[existingIdx], quantity: copy[existingIdx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          tempId: `${item.id}_${Date.now()}_${Math.random()}`,
          menuItemId: item.id,
          name: item.name,
          variantName: variant?.name || null,
          addons,
          quantity: 1,
          unitPrice,
          addonsTotal,
          taxRate: item.taxRate,
          specialInstructions: note,
          kitchenStationId: item.kitchenStationId,
        },
      ];
    });
  };

  const cartSubtotal = cart.reduce((s, c) => s + (c.unitPrice + c.addonsTotal) * c.quantity, 0);
  const discountVal = Math.min(cartSubtotal, Math.max(0, Number(discountAmount) || 0));
  const afterDiscount = Math.max(0, cartSubtotal - discountVal);
  const serviceChargeVal =
    config?.enableServiceCharge && orderType === 'DINE_IN'
      ? Math.round(afterDiscount * (config.serviceChargePercent / 100) * 100) / 100
      : 0;
  const packagingVal =
    config?.enablePackagingCharge && (orderType === 'TAKEAWAY' || orderType === 'DELIVERY' || orderType === 'ONLINE')
      ? Number(config.defaultPackagingCharge || 0)
      : 0;
  const estimatedTax = config?.enableGst
    ? cart.reduce((s, c) => {
        const lineNet = ((c.unitPrice + c.addonsTotal) * c.quantity) * (cartSubtotal > 0 ? afterDiscount / cartSubtotal : 1);
        return s + (config.isTaxInclusive ? 0 : (lineNet * c.taxRate) / 100);
      }, 0)
    : 0;
  const cartGrandTotal = Math.round(afterDiscount + serviceChargeVal + packagingVal + estimatedTax);

  const handlePlaceOrder = async (sendKot: boolean, openSettleAfter = false) => {
    if (cart.length === 0) {
      toast.error(isHi ? 'कृपया ऑर्डर में आइटम जोड़ें' : 'Please add items to the order');
      return;
    }
    if (orderType === 'DINE_IN' && !selectedTableId && !selectedRunningOrder) {
      toast.error(isHi ? 'डाइन-इन ऑर्डर के लिए कृपया टेबल चुनें' : 'Please select a table for Dine-in order');
      return;
    }

    try {
      setSubmitting(true);
      let res;
      if (selectedRunningOrder) {
        res = await fetch('/api/restaurant/orders', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'ADD_ITEMS',
            orderId: selectedRunningOrder.id,
            items: cart,
          }),
        });
      } else {
        res = await fetch('/api/restaurant/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderType,
            tableId: orderType === 'DINE_IN' ? selectedTableId : null,
            customerName: customerName.trim() || 'Walk-in Guest',
            customerMobile: customerMobile.trim() || null,
            guestCount,
            discountAmount: discountVal,
            sendKot,
            items: cart,
          }),
        });
      }

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save order');
      }

      toast.success(
        selectedRunningOrder
          ? (isHi ? `${json.order.orderNumber} में आइटम जुड़े और KOT भेजा गया` : `Added items & KOT sent for ${json.order.orderNumber}`)
          : (isHi ? `ऑर्डर ${json.order.orderNumber} बना${sendKot ? ' और किचन को KOT भेजा गया!' : '!'}` : `Order ${json.order.orderNumber} created${sendKot ? ' & KOT sent to kitchen!' : '!'}`)
      );
      setCart([]);
      setDiscountAmount('0');
      setSelectedRunningOrder(null);
      await loadPosData();

      if (openSettleAfter && json.order) {
        setSettlingOrder(json.order);
        setPaymentSplits([{ method: 'CASH', amount: String(json.order.balanceDue || json.order.total), reference: '' }]);
      }
    } catch (err: any) {
      toast.error(err.message || 'Error placing order');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSettleOrder = async () => {
    if (!settlingOrder) return;
    try {
      setSubmitting(true);
      const cleanSplits = paymentSplits
        .filter((s) => Number(s.amount) > 0)
        .map((s) => ({
          method: s.method,
          amount: Number(s.amount),
          reference: s.reference.trim() || undefined,
        }));

      if (cleanSplits.length === 0) {
        toast.error(isHi ? 'कृपया भुगतान राशि दर्ज करें' : 'Please enter payment amount');
        return;
      }

      const res = await fetch('/api/restaurant/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SETTLE',
          orderId: settlingOrder.id,
          payments: cleanSplits,
          customerName: settlingOrder.customerName,
          customerMobile: settlingOrder.customerMobile,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to settle bill');

      toast.success(isHi ? `बिल सेटल हुआ! चालान #${json.invoice?.invoiceNumber} बन गया।` : `Bill settled! Invoice #${json.invoice?.invoiceNumber} generated.`);
      setSettlingOrder(null);
      setSelectedRunningOrder(null);
      await loadPosData();
    } catch (err: any) {
      toast.error(err.message || 'Settlement failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrderItem = async (orderId: string, orderItemId: string) => {
    try {
      const res = await fetch('/api/restaurant/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CANCEL_ITEM', orderId, orderItemId, reason: 'Cancelled from POS' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to cancel item');
      toast.success(isHi ? 'आइटम रद्द हुआ और कच्चा माल स्टॉक वापस जुड़ गया' : 'Item cancelled & raw material stock restored');
      setSelectedRunningOrder(json.order);
      loadPosData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <RestaurantGuard>
      <div className="space-y-4">
        {/* Top Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#173653] text-white flex items-center justify-center">
              <UtensilsCrossed className="w-4 h-4 text-emerald-300" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-[#071D35]">{isHi ? 'क्विक रेस्टोरेंट POS' : 'Quick Restaurant POS'}</h1>
              <p className="text-[11px] text-slate-500">{isHi ? 'डाइन-इन • टेकअवे • डिलीवरी • KOT और बिलिंग' : 'Dine-In • Takeaway • Delivery • KOT & Billing'}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/restaurant/tables"
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {isHi ? 'टेबल्स' : 'Tables'} ({tables.filter((t) => t.status === 'OCCUPIED').length} {isHi ? 'चालू' : 'Running'})
            </Link>
            <Link
              href="/restaurant/kds"
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <ChefHat className="w-3.5 h-3.5 text-[#2878CE]" />
              <span>{isHi ? 'किचन डिस्प्ले' : 'Kitchen Display'}</span>
            </Link>
            <button
              type="button"
              onClick={loadPosData}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title={isHi ? 'रिफ्रेश' : 'Refresh'}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* POS Mode Tabs: Menu vs Active Running Orders & Tables */}
        <div className="flex flex-wrap items-center gap-2 bg-white rounded-2xl border border-slate-200 p-2">
          <button
            type="button"
            onClick={() => setPosTab('MENU')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              posTab === 'MENU'
                ? 'bg-[#173653] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {isHi ? 'मेनू व ऑर्डर' : 'Menu & Order'} ({menuItems.length})
          </button>
          <button
            type="button"
            onClick={() => setPosTab('ACTIVE')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-2 ${
              posTab === 'ACTIVE'
                ? 'bg-[#173653] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>{isHi ? 'चालू ऑर्डर व टेबल्स' : 'Active Running Orders & Tables'}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              posTab === 'ACTIVE' ? 'bg-emerald-500 text-white' : 'bg-emerald-100 text-emerald-800'
            }`}>
              {activeOrders.length}
            </span>
          </button>
        </div>

        {/* Main POS Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Menu Browser OR Active Running Orders/Tables (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            {posTab === 'MENU' ? (
              <>
                {/* Search & Categories */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isHi ? 'डिश का नाम या शॉर्ट कोड खोजें...' : 'Search dish name or short code...'}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#173653] focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCat('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                    selectedCat === 'ALL'
                      ? 'bg-[#173653] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {isHi ? 'सभी आइटम' : 'All Items'} ({menuItems.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCat(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                      selectedCat === cat.id
                        ? 'bg-[#173653] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Menu Grid */}
            {filteredMenu.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700">{isHi ? 'कोई मेनू आइटम नहीं मिला' : 'No menu items found'}</p>
                <p className="text-xs text-slate-500">{isHi ? 'बिलिंग शुरू करने के लिए मेनू प्रबंधन में डिश जोड़ें।' : 'Add dishes in Menu Management to start billing.'}</p>
                <Link
                  href="/restaurant/menu"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold mt-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isHi ? 'मेनू आइटम जोड़ें' : 'Add Menu Items'}</span>
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {filteredMenu.map((item) => {
                  const unavailable = !item.isAvailable || item.isOutOfStock;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleAddItemClick(item)}
                      disabled={unavailable}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between min-h-[100px] ${
                        unavailable
                          ? 'bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed'
                          : 'bg-white border-slate-200 hover:border-[#173653] hover:shadow-xs active:scale-[0.98]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <DietaryDot type={item.dietaryType} />
                          <div className="flex items-center gap-1">
                            {(item.orderFrequency || 0) > 0 && (
                              <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-[#008A36] border border-emerald-200">
                                {item.orderFrequency}x
                              </span>
                            )}
                            {item.shortCode && (
                              <span className="text-[10px] font-mono text-slate-400">#{item.shortCode}</span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs font-bold text-slate-900 line-clamp-2">{item.name}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100">
                        <span className="text-xs font-bold text-[#008A36] tabular-nums">
                          ₹{item.sellingPrice}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {Array.isArray(item.variants) && item.variants.length > 0 ? (isHi ? 'विकल्प' : 'Variants') : (isHi ? '+ जोड़ें' : '+ Add')}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
              </>
            ) : (
              <div className="space-y-4">
                {/* Running Tables Overview */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {isHi ? 'चालू व सभी टेबल्स' : 'Tables Status'} ({tables.filter((t) => t.status === 'OCCUPIED').length} {isHi ? 'व्यस्त' : 'Occupied'} / {tables.length})
                    </h2>
                    <Link href="/restaurant/tables" className="text-xs font-semibold text-[#2878CE] hover:underline">
                      {isHi ? 'फ्लोर प्लान खोलें' : 'Floor Plan'}
                    </Link>
                  </div>
                  {tables.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">{isHi ? 'कोई टेबल नहीं बनी है।' : 'No tables configured yet.'}</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {tables.map((t) => {
                        const isOccupied = t.status === 'OCCUPIED';
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              if (t.activeOrder) {
                                const found = activeOrders.find((o) => o.id === t.activeOrder.id) || t.activeOrder;
                                setSelectedRunningOrder(found);
                              } else {
                                setSelectedRunningOrder(null);
                                setOrderType('DINE_IN');
                                setSelectedTableId(t.id);
                                setPosTab('MENU');
                              }
                            }}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              isOccupied
                                ? 'bg-rose-50 border-rose-300 text-rose-900'
                                : t.status === 'RESERVED'
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>{isHi ? 'टेबल' : 'Table'} {t.tableNumber}</span>
                              <span className="text-[9.5px] uppercase">{t.status}</span>
                            </div>
                            <p className="text-[10.5px] opacity-80 mt-0.5">
                              {t.activeOrder ? `${t.activeOrder.orderNumber} • ₹${t.activeOrder.total}` : `${t.capacity} ${isHi ? 'सीटें' : 'Seats'}`}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Running Orders Strip */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {isHi ? 'चालू ऑर्डर' : 'Active Running Orders'} ({activeOrders.length})
                    </h2>
                    {selectedRunningOrder && (
                      <button
                        type="button"
                        onClick={() => setSelectedRunningOrder(null)}
                        className="text-xs font-semibold text-[#2878CE] hover:underline cursor-pointer"
                      >
                        {isHi ? '+ नया ऑर्डर शुरू करें' : '+ Start New Order'}
                      </button>
                    )}
                  </div>

                  {activeOrders.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3">{isHi ? 'अभी कोई चालू ऑर्डर नहीं है।' : 'No active running orders.'}</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {activeOrders.map((ord) => (
                        <div
                          key={ord.id}
                          onClick={() => setSelectedRunningOrder(ord)}
                          className={`p-3 rounded-xl border cursor-pointer transition-all ${
                            selectedRunningOrder?.id === ord.id
                              ? 'border-[#173653] bg-slate-50'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#071D35]">{ord.orderNumber}</span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#2878CE]">
                              {ord.table ? `${isHi ? 'टेबल' : 'Table'} ${ord.table.tableNumber}` : ord.orderType}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                            <span>{ord.items?.filter((i: any) => !i.isCancelled).length || 0} {isHi ? 'आइटम' : 'items'} • {ord.status}</span>
                            <span className="font-bold text-slate-900">₹{ord.total}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRunningOrder(ord);
                                setPosTab('MENU');
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer hover:bg-slate-50"
                            >
                              {isHi ? '+ आइटम जोड़ें' : '+ Add Items'}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSettlingOrder(ord);
                                setPaymentSplits([{ method: 'CASH', amount: String(ord.balanceDue || ord.total), reference: '' }]);
                              }}
                              className="flex-1 py-1.5 rounded-lg bg-[#008A36] hover:bg-[#006B2B] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              {isHi ? 'बिल सेटल करें' : 'Settle / Bill'} ₹{ord.balanceDue || ord.total}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Current Order Ticket / Cart (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-4 lg:sticky lg:top-20 shadow-xs">
            {selectedRunningOrder ? (
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#173653]">
                    {isHi ? 'संपादन:' : 'Editing'} {selectedRunningOrder.orderNumber} {selectedRunningOrder.table ? `(${isHi ? 'टेबल' : 'Table'} ${selectedRunningOrder.table.tableNumber})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedRunningOrder(null)}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {isHi ? 'बंद करें' : 'Close'}
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1.5">
                  {selectedRunningOrder.items
                    ?.filter((i: any) => !i.isCancelled)
                    .map((it: any) => (
                      <div key={it.id} className="flex items-center justify-between text-xs bg-white p-2 rounded-lg border border-slate-200">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">
                            {it.quantity}x {it.name} {it.variantName ? `(${it.variantName})` : ''}
                          </p>
                          <p className="text-[10px] text-slate-500">KOT: {it.kotStatus}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold tabular-nums">₹{it.lineTotal}</span>
                          <button
                            type="button"
                            onClick={() => handleCancelOrderItem(selectedRunningOrder.id, it.id)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                            title="Cancel Item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-blue-200 text-xs font-bold text-[#071D35]">
                  <span>{isHi ? 'कुल योग:' : 'Running Total:'} ₹{selectedRunningOrder.total}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSettlingOrder(selectedRunningOrder);
                      setPaymentSplits([{ method: 'CASH', amount: String(selectedRunningOrder.balanceDue || selectedRunningOrder.total), reference: '' }]);
                    }}
                    className="px-3 py-1 rounded-lg bg-[#008A36] text-white text-xs font-semibold cursor-pointer"
                  >
                    {isHi ? 'बिल व भुगतान' : 'Bill & Pay'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Order Type Tabs */}
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 bg-slate-100 p-1 rounded-xl">
                  {(['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'ONLINE', 'COUNTER'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setOrderType(type)}
                      className={`py-1.5 rounded-lg text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer ${
                        orderType === type
                          ? 'bg-[#173653] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {type.replace('_', ' ')}
                    </button>
                  ))}
                </div>

                {/* Table & Guest Details */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {orderType === 'DINE_IN' && (
                    <div className="col-span-2">
                      <select
                        value={selectedTableId}
                        onChange={(e) => setSelectedTableId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-800"
                      >
                        <option value="">{isHi ? '-- टेबल चुनें --' : '-- Select Table --'}</option>
                        {tables.map((t) => (
                          <option key={t.id} value={t.id}>
                            {isHi ? 'टेबल' : 'Table'} {t.tableNumber} {t.name ? `(${t.name})` : ''} — {t.status} ({isHi ? 'क्षमता' : 'Cap'}: {t.capacity})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={isHi ? 'ग्राहक का नाम (वैकल्पिक)' : 'Guest Name (Optional)'}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                  <input
                    type="tel"
                    value={customerMobile}
                    onChange={(e) => setCustomerMobile(e.target.value)}
                    placeholder={isHi ? 'मोबाइल (WhatsApp के लिए)' : 'Mobile (for WhatsApp)'}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
              </>
            )}

            {/* Cart Items */}
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {cart.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  {isHi ? 'ऑर्डर में जोड़ने के लिए बाईं ओर से डिश चुनें।' : `Tap dishes on the left to add them to ${selectedRunningOrder ? 'this running order' : 'the KOT'}.`}
                </div>
              ) : (
                cart.map((c) => (
                  <div key={c.tempId} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {c.name} {c.variantName ? `(${c.variantName})` : ''}
                        </p>
                        {c.addons.length > 0 && (
                          <p className="text-[10px] text-slate-500">
                            + {c.addons.map((a) => a.name).join(', ')}
                          </p>
                        )}
                        {c.specialInstructions && (
                          <p className="text-[10px] text-amber-700 italic">Note: {c.specialInstructions}</p>
                        )}
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums">
                        ₹{((c.unitPrice + c.addonsTotal) * c.quantity).toFixed(0)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((x) => (x.tempId === c.tempId ? { ...x, quantity: x.quantity - 1 } : x))
                                .filter((x) => x.quantity > 0)
                            )
                          }
                          className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-bold">{c.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((x) => (x.tempId === c.tempId ? { ...x, quantity: x.quantity + 1 } : x))
                            )
                          }
                          className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((x) => x.tempId !== c.tempId))}
                        className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Totals & Discount */}
            {cart.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>{isHi ? 'उप-योग' : 'Subtotal'}</span>
                  <span className="tabular-nums font-medium">₹{cartSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>{isHi ? 'छूट (₹)' : 'Discount (₹)'}</span>
                  <input
                    type="number"
                    min="0"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-20 px-2 py-1 rounded border border-slate-200 text-right text-xs"
                  />
                </div>
                {serviceChargeVal > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{isHi ? 'सर्विस चार्ज' : 'Service Charge'} ({config?.serviceChargePercent}%)</span>
                    <span className="tabular-nums">₹{serviceChargeVal.toFixed(2)}</span>
                  </div>
                )}
                {packagingVal > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{isHi ? 'पैकेजिंग चार्ज' : 'Packaging Charge'}</span>
                    <span className="tabular-nums">₹{packagingVal.toFixed(2)}</span>
                  </div>
                )}
                {config?.enableGst && (
                  <div className="flex justify-between text-slate-600">
                    <span>{isHi ? 'GST' : 'GST'} {config?.isTaxInclusive ? (isHi ? '(शामिल)' : '(Included)') : ''}</span>
                    <span className="tabular-nums">₹{estimatedTax.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm text-[#071D35] pt-1.5 border-t border-dashed border-slate-200">
                  <span>{isHi ? 'कुल राशि' : 'Grand Total'}</span>
                  <span className="text-[#008A36] tabular-nums">₹{cartGrandTotal}</span>
                </div>
              </div>
            )}

            {/* POS Action Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={submitting || cart.length === 0}
                onClick={() => handlePlaceOrder(true, false)}
                className="py-2.5 px-3 rounded-xl bg-[#173653] hover:bg-[#071D35] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ChefHat className="w-4 h-4" />
                <span>{selectedRunningOrder ? (isHi ? 'जोड़ें व KOT भेजें' : 'Add & Send KOT') : (isHi ? 'KOT भेजें' : 'Send KOT')}</span>
              </button>

              <button
                type="button"
                disabled={submitting || cart.length === 0}
                onClick={() => handlePlaceOrder(true, true)}
                className="py-2.5 px-3 rounded-xl bg-[#008A36] hover:bg-[#006B2B] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-4 h-4" />
                <span>{isHi ? 'KOT व बिल सेटल करें' : 'KOT & Settle Bill'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Variant / Add-on Modal */}
        {customizingItem && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-[#071D35]">{customizingItem.name}</h3>
                <button type="button" onClick={() => setCustomizingItem(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {Array.isArray(customizingItem.variants) && customizingItem.variants.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">{isHi ? 'पोर्शन / साइज चुनें' : 'Select Portion / Size'}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {customizingItem.variants.map((v) => (
                      <button
                        key={v.name}
                        type="button"
                        onClick={() => setChosenVariant(v)}
                        className={`p-2 rounded-xl border text-xs font-semibold flex justify-between cursor-pointer ${
                          chosenVariant?.name === v.name
                            ? 'border-[#173653] bg-slate-50 text-[#173653]'
                            : 'border-slate-200 text-slate-700'
                        }`}
                      >
                        <span>{v.name}</span>
                        <span>₹{v.price}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(customizingItem.addons) && customizingItem.addons.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">{isHi ? 'ऐड-ऑन और टॉपिंग' : 'Add-ons & Toppings'}</p>
                  <div className="space-y-1.5">
                    {customizingItem.addons.map((a) => {
                      const active = chosenAddons.some((x) => x.name === a.name);
                      return (
                        <button
                          key={a.name}
                          type="button"
                          onClick={() =>
                            setChosenAddons((prev) =>
                              active ? prev.filter((x) => x.name !== a.name) : [...prev, a]
                            )
                          }
                          className={`w-full p-2 rounded-xl border text-xs font-medium flex justify-between cursor-pointer ${
                            active ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-slate-200'
                          }`}
                        >
                          <span>{a.name}</span>
                          <span>+₹{a.price}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">{isHi ? 'विशेष किचन निर्देश' : 'Special Kitchen Instructions'}</label>
                <input
                  type="text"
                  value={itemNote}
                  onChange={(e) => setItemNote(e.target.value)}
                  placeholder={isHi ? 'जैसे: कम तीखा, बिना प्याज...' : 'e.g. Less spicy, no onion...'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  pushToCart(customizingItem, chosenVariant, chosenAddons, itemNote);
                  setCustomizingItem(null);
                }}
                className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer"
              >
                {isHi ? 'ऑर्डर में जोड़ें' : 'Add to Order'}
              </button>
            </div>
          </div>
        )}

        {/* Settle / Split Payment Modal */}
        {settlingOrder && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#071D35]">{isHi ? 'बिल सेटल करें' : 'Settle Bill'} • {settlingOrder.orderNumber}</h3>
                  <p className="text-xs text-slate-500">{isHi ? 'कुल देय राशि:' : 'Total Payable:'} ₹{settlingOrder.balanceDue || settlingOrder.total}</p>
                </div>
                <button type="button" onClick={() => setSettlingOrder(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                {paymentSplits.map((sp, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={sp.method}
                      onChange={(e) => {
                        const copy = [...paymentSplits];
                        copy[idx].method = e.target.value as any;
                        setPaymentSplits(copy);
                      }}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
                    >
                      <option value="CASH">{isHi ? 'नकद (Cash)' : 'Cash'}</option>
                      <option value="UPI">UPI</option>
                      <option value="CARD">{isHi ? 'कार्ड (Card)' : 'Card'}</option>
                      <option value="BANK_TRANSFER">{isHi ? 'बैंक' : 'Bank'}</option>
                    </select>
                    <input
                      type="number"
                      value={sp.amount}
                      onChange={(e) => {
                        const copy = [...paymentSplits];
                        copy[idx].amount = e.target.value;
                        setPaymentSplits(copy);
                      }}
                      placeholder="Amount ₹"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                    />
                    {paymentSplits.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPaymentSplits((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => setPaymentSplits((prev) => [...prev, { method: 'UPI', amount: '', reference: '' }])}
                  className="text-xs font-semibold text-[#2878CE] hover:underline cursor-pointer"
                >
                  {isHi ? '+ स्प्लिट भुगतान विधि जोड़ें' : '+ Add Split Payment Method'}
                </button>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettlingOrder(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSettleOrder}
                  className="flex-1 py-2.5 rounded-xl bg-[#008A36] hover:bg-[#006B2B] text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting ? (isHi ? 'चालान बन रहा है...' : 'Generating Invoice...') : (isHi ? 'पूरा करें व बिल बनाएं' : 'Complete & Generate Bill')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </RestaurantGuard>
  );
}
