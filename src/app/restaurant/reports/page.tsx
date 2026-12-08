'use client';

import React, { useState, useEffect, useCallback } from 'react';
import ExcelJS from 'exceljs';
import { BarChart3, Download, Printer, RefreshCw } from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n/context';

export default function RestaurantReportsPage() {
  const toast = useToast();
  const { locale } = useTranslation();
  const isHi = locale === 'hi';
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [tab, setTab] = useState<'SALES' | 'ITEMS' | 'TABLES_WAITERS' | 'FOOD_COST' | 'WASTAGE'>('SALES');

  const loadReports = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/restaurant/reports?startDate=${startDate}&endDate=${endDate}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (json.success) setData(json);
    } catch {
      toast.error(isHi ? 'रेस्टोरेंट रिपोर्ट लोड करने में त्रुटि' : 'Failed to load restaurant reports');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, toast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExportExcel = async () => {
    if (!data) return;
    const wb = new ExcelJS.Workbook();
    const salesSheet = wb.addWorksheet('Daily Sales');
    salesSheet.addRow(['Date', 'Orders', 'Total Sales (INR)', 'GST Tax (INR)']);
    for (const d of data.dailySales || []) {
      salesSheet.addRow([d.date, d.orders, d.sales, d.tax]);
    }

    const itemSheet = wb.addWorksheet('Item Profitability');
    itemSheet.addRow(['Dish', 'Category', 'Qty Sold', 'Revenue', 'Food Cost', 'Profit']);
    for (const it of data.itemWiseSales || []) {
      itemSheet.addRow([it.name, it.category, it.qty, it.revenue, it.foodCost, it.profit]);
    }

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Restaurant_Report_${startDate}_to_${endDate}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = data?.summary;

  return (
    <RestaurantGuard>
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[#071D35]">{isHi ? 'रेस्टोरेंट रिपोर्ट्स व फूड कॉस्टिंग' : 'Restaurant Reports & Food Costing'}</h1>
            <p className="text-xs text-slate-500">{isHi ? 'बिक्री, GST, वेटर/किचन प्रदर्शन, मेनू लाभप्रदता और बर्बादी' : 'Sales, GST, Waiter/Kitchen performance, Menu profitability & Wastage'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs" />
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs" />
            <button type="button" onClick={handleExportExcel} className="px-3 py-2 rounded-xl bg-[#008A36] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              <span>{isHi ? 'Excel निर्यात' : 'Export Excel'}</span>
            </button>
            <button type="button" onClick={() => window.print()} className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer">
              <Printer className="w-3.5 h-3.5" />
              <span>{isHi ? 'प्रिंट / PDF' : 'Print / PDF'}</span>
            </button>
          </div>
        </div>

        {/* KPI Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500">{isHi ? 'कुल आय' : 'Total Revenue'}</span>
            <p className="text-xl font-bold text-[#071D35] mt-1 tabular-nums">₹{Math.round(s?.totalRevenue || 0).toLocaleString('en-IN')}</p>
            <p className="text-[10.5px] text-slate-400">{s?.totalOrders || 0} {isHi ? 'ऑर्डर' : 'orders'}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500">{isHi ? 'संग्रहित GST' : 'GST Collected'}</span>
            <p className="text-xl font-bold text-[#2878CE] mt-1 tabular-nums">₹{Math.round(s?.totalTax || 0).toLocaleString('en-IN')}</p>
            <p className="text-[10.5px] text-slate-400">CGST: ₹{Math.round(s?.cgstTotal || 0)} • SGST: ₹{Math.round(s?.sgstTotal || 0)}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500">{isHi ? 'फूड कॉस्ट + बर्बादी' : 'Food Cost + Wastage'}</span>
            <p className="text-xl font-bold text-rose-600 mt-1 tabular-nums">₹{Math.round((s?.totalFoodCost || 0) + (s?.totalWastageCost || 0)).toLocaleString('en-IN')}</p>
            <p className="text-[10.5px] text-slate-400">{isHi ? 'बर्बादी:' : 'Wastage:'} ₹{Math.round(s?.totalWastageCost || 0)}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500">{isHi ? 'औसत किचन समय' : 'Avg Kitchen Prep'}</span>
            <p className="text-xl font-bold text-[#173653] mt-1 tabular-nums">{s?.avgKitchenPrepMinutes || 0} {isHi ? 'मिनट' : 'min'}</p>
            <p className="text-[10.5px] text-slate-400">{isHi ? 'KOT से तैयार होने तक' : 'KOT to Ready time'}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500">{isHi ? 'अनुमानित शुद्ध लाभ' : 'Est. Net Profit'}</span>
            <p className="text-xl font-bold text-[#008A36] mt-1 tabular-nums">₹{Math.round(s?.estimatedNetProfit || 0).toLocaleString('en-IN')}</p>
            <p className="text-[10.5px] text-slate-400">{isHi ? 'खर्च व फूड कॉस्ट के बाद' : 'After expenses & food cost'}</p>
          </div>
        </div>

        {/* Report Tabs */}
        <div className="flex flex-wrap gap-2 print:hidden">
          {[
            { id: 'SALES', label: isHi ? 'दैनिक व भुगतान बिक्री' : 'Daily & Payment Sales' },
            { id: 'ITEMS', label: isHi ? 'आइटम व श्रेणी बिक्री' : 'Item & Category Sales' },
            { id: 'TABLES_WAITERS', label: isHi ? 'टेबल व वेटर' : 'Tables & Waiters' },
            { id: 'FOOD_COST', label: isHi ? 'मेनू लाभप्रदता' : 'Menu Profitability' },
            { id: 'WASTAGE', label: isHi ? 'बर्बादी रिपोर्ट' : 'Wastage Report' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                tab === t.id ? 'bg-[#173653] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        {tab === 'SALES' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-3.5 border-b border-slate-100 font-bold text-xs text-[#071D35]">{isHi ? 'दैनिक बिक्री विवरण' : 'Daily Sales Breakdown'}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[420px]">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr><th className="p-3">{isHi ? 'तारीख' : 'Date'}</th><th className="p-3">{isHi ? 'ऑर्डर' : 'Orders'}</th><th className="p-3">{isHi ? 'टैक्स' : 'Tax'}</th><th className="p-3 text-right">{isHi ? 'बिक्री' : 'Sales'}</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.dailySales || []).length === 0 ? (
                      <tr><td colSpan={4} className="p-6 text-center text-slate-400">{isHi ? 'इस अवधि में कोई बिक्री डेटा नहीं है।' : 'No sales recorded in this date range.'}</td></tr>
                    ) : (
                      (data?.dailySales || []).map((d: any) => (
                        <tr key={d.date}><td className="p-3">{d.date}</td><td className="p-3">{d.orders}</td><td className="p-3">₹{d.tax.toFixed(2)}</td><td className="p-3 text-right font-bold">₹{d.sales.toLocaleString('en-IN')}</td></tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <h3 className="font-bold text-xs text-[#071D35] border-b border-slate-100 pb-2">{isHi ? 'भुगतान के तरीके' : 'Payment Methods'}</h3>
              {(data?.paymentBreakdown || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">{isHi ? 'कोई भुगतान डेटा नहीं।' : 'No payments recorded yet.'}</p>
              ) : (
                (data?.paymentBreakdown || []).map((p: any) => (
                  <div key={p.method} className="flex justify-between text-xs py-1">
                    <span className="font-semibold text-slate-700">{p.method} ({p.count})</span>
                    <span className="font-bold text-[#008A36]">₹{p.amount.toLocaleString('en-IN')}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'ITEMS' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[540px]">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr><th className="p-3">{isHi ? 'डिश का नाम' : 'Dish Name'}</th><th className="p-3">{isHi ? 'श्रेणी' : 'Category'}</th><th className="p-3">{isHi ? 'मात्रा' : 'Qty'}</th><th className="p-3">{isHi ? 'आय' : 'Revenue'}</th><th className="p-3">{isHi ? 'फूड कॉस्ट' : 'Food Cost'}</th><th className="p-3 text-right">{isHi ? 'सकल लाभ' : 'Gross Profit'}</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.itemWiseSales || []).length === 0 ? (
                    <tr><td colSpan={6} className="p-6 text-center text-slate-400">{isHi ? 'कोई आइटम बिक्री डेटा नहीं।' : 'No item sales found for this period.'}</td></tr>
                  ) : (
                    (data?.itemWiseSales || []).map((it: any, idx: number) => (
                      <tr key={idx}><td className="p-3 font-bold">{it.name}</td><td className="p-3 text-slate-500">{it.category}</td><td className="p-3">{it.qty}</td><td className="p-3 font-semibold">₹{it.revenue}</td><td className="p-3 text-rose-600">₹{it.foodCost.toFixed(2)}</td><td className="p-3 text-right font-bold text-emerald-700">₹{it.profit.toFixed(2)}</td></tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'TABLES_WAITERS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <h3 className="font-bold text-xs text-[#071D35] border-b border-slate-100 pb-2">{isHi ? 'टेबल के अनुसार बिक्री' : 'Table-Wise Sales'}</h3>
              {(data?.tableWiseSales || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">{isHi ? 'कोई टेबल बिक्री नहीं।' : 'No table-wise sales yet.'}</p>
              ) : (
                (data?.tableWiseSales || []).map((t: any) => (
                  <div key={t.tableNumber} className="flex justify-between text-xs py-1 border-b border-slate-50">
                    <span className="font-semibold">{isHi ? 'टेबल' : 'Table'} {t.tableNumber} ({t.orders} {isHi ? 'ऑर्डर' : 'orders'})</span>
                    <span className="font-bold">₹{t.revenue.toLocaleString('en-IN')}</span>
                  </div>
                ))
              )}
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <h3 className="font-bold text-xs text-[#071D35] border-b border-slate-100 pb-2">{isHi ? 'वेटर प्रदर्शन' : 'Waiter Performance'}</h3>
              {(data?.waiterPerformance || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">{isHi ? 'कोई वेटर डेटा नहीं।' : 'No waiter performance data yet.'}</p>
              ) : (
                (data?.waiterPerformance || []).map((w: any) => (
                  <div key={w.waiterName} className="flex justify-between text-xs py-1 border-b border-slate-50">
                    <span className="font-semibold">{w.waiterName} ({w.orders} {isHi ? 'ऑर्डर' : 'orders'})</span>
                    <span className="font-bold">₹{w.revenue.toLocaleString('en-IN')}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'FOOD_COST' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[520px]">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr><th className="p-3">{isHi ? 'मेनू आइटम' : 'Menu Item'}</th><th className="p-3">{isHi ? 'बिक्री मूल्य' : 'Selling Price'}</th><th className="p-3">{isHi ? 'रेसिपी लागत' : 'Recipe Cost'}</th><th className="p-3">{isHi ? 'मार्जिन (₹)' : 'Margin (₹)'}</th><th className="p-3 text-right">{isHi ? 'मार्जिन %' : 'Margin %'}</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.menuProfitability || []).length === 0 ? (
                    <tr><td colSpan={5} className="p-6 text-center text-slate-400">{isHi ? 'कोई मेनू लागत डेटा नहीं।' : 'No menu items found.'}</td></tr>
                  ) : (
                    (data?.menuProfitability || []).map((m: any) => (
                      <tr key={m.id}><td className="p-3 font-bold">{m.name}</td><td className="p-3">₹{m.sellingPrice}</td><td className="p-3">₹{m.costPrice}</td><td className="p-3 font-semibold text-emerald-700">₹{m.margin.toFixed(2)}</td><td className="p-3 text-right font-bold">{m.marginPercent}%</td></tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'WASTAGE' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[520px]">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr><th className="p-3">{isHi ? 'तारीख' : 'Date'}</th><th className="p-3">{isHi ? 'सामग्री' : 'Ingredient'}</th><th className="p-3">{isHi ? 'बर्बाद मात्रा' : 'Wasted Qty'}</th><th className="p-3">{isHi ? 'अनुमानित नुकसान' : 'Est. Loss'}</th><th className="p-3">{isHi ? 'कारण' : 'Reason'}</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.wastageReport || []).length === 0 ? (
                    <tr><td colSpan={5} className="p-6 text-center text-slate-400">{isHi ? 'कोई बर्बादी प्रविष्टि नहीं।' : 'No wastage entries recorded.'}</td></tr>
                  ) : (
                    (data?.wastageReport || []).map((w: any) => (
                      <tr key={w.id}><td className="p-3">{new Date(w.createdAt).toLocaleDateString('en-IN')}</td><td className="p-3 font-bold">{w.materialName}</td><td className="p-3">{w.displayQty} {w.displayUnit}</td><td className="p-3 text-rose-600 font-bold">₹{w.estimatedCost}</td><td className="p-3">{w.reason}</td></tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </RestaurantGuard>
  );
}
