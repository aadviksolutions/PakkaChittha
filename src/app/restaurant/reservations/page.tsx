'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, Plus, Users, Phone, CheckCircle2, X, Clock } from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n/context';

export default function RestaurantReservationsPage() {
  const toast = useToast();
  const { locale } = useTranslation();
  const isHi = locale === 'hi';
  const [reservations, setReservations] = useState<any[]>([]);
  const [tables, setTables] = useState<any[]>([]);
  const [filterDate, setFilterDate] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [reservationDate, setReservationDate] = useState(new Date().toISOString().split('T')[0]);
  const [timeSlot, setTimeSlot] = useState('20:00');
  const [guestCount, setGuestCount] = useState('4');
  const [tableId, setTableId] = useState('');
  const [status, setStatus] = useState<'CONFIRMED' | 'WAITLIST'>('CONFIRMED');

  const loadData = useCallback(async () => {
    try {
      const q = filterDate ? `?date=${filterDate}` : '';
      const [resReq, tblReq] = await Promise.all([
        fetch(`/api/restaurant/reservations${q}`, { cache: 'no-store' }),
        fetch('/api/restaurant/tables', { cache: 'no-store' }),
      ]);
      const [rJson, tJson] = await Promise.all([resReq.json(), tblReq.json()]);
      if (rJson.success) setReservations(rJson.reservations || []);
      if (tJson.success) setTables(tJson.tables || []);
    } catch {
      toast.error(isHi ? 'बुकिंग लोड करने में त्रुटि' : 'Failed to load reservations');
    }
  }, [filterDate, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/restaurant/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerMobile,
          reservationDate,
          timeSlot,
          guestCount: Number(guestCount) || 2,
          tableId: tableId || null,
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save booking');
      toast.success(isHi ? 'बुकिंग सहेजी गई' : 'Reservation created');
      setShowModal(false);
      setCustomerName('');
      setCustomerMobile('');
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const updateStatus = async (id: string, nextStatus: string) => {
    await fetch('/api/restaurant/reservations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: nextStatus }),
    });
    toast.success(isHi ? `स्थिति ${nextStatus} पर अपडेट हुई` : `Marked as ${nextStatus}`);
    loadData();
  };

  return (
    <RestaurantGuard>
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[#071D35]">{isHi ? 'टेबल बुकिंग व प्रतीक्षा सूची' : 'Table Reservations & Waitlist'}</h1>
            <p className="text-xs text-slate-500">{isHi ? 'एडवांस बुकिंग, मेहमान संख्या, टेबल आवंटन व प्रतीक्षा सूची प्रबंधित करें' : 'Manage advance bookings, guest counts, table allocation & waiting list'}</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="px-4 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isHi ? 'नई बुकिंग' : 'New Booking'}</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">{isHi ? 'अतिथि' : 'Guest'}</th>
                  <th className="p-3">{isHi ? 'तारीख व समय' : 'Date & Time'}</th>
                  <th className="p-3">{isHi ? 'मेहमान / टेबल' : 'Guests / Table'}</th>
                  <th className="p-3">{isHi ? 'स्थिति' : 'Status'}</th>
                  <th className="p-3 text-right">{isHi ? 'कार्रवाई' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservations.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3">
                      <p className="font-bold text-slate-900">{r.customerName}</p>
                      <p className="text-[11px] text-slate-500">{r.customerMobile}</p>
                    </td>
                    <td className="p-3 text-slate-700">
                      {new Date(r.reservationDate).toLocaleDateString('en-IN')} • {r.timeSlot}
                    </td>
                    <td className="p-3 text-slate-700">
                      {r.guestCount} {isHi ? 'मेहमान' : 'Guests'} {r.table ? `• ${isHi ? 'टेबल' : 'Table'} ${r.table.tableNumber}` : `• ${isHi ? 'असाइन नहीं' : 'Unassigned'}`}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px]">
                        {r.status}
                      </span>
                    </td>
                    <td className="p-3 text-right space-x-1.5">
                      {r.status !== 'SEATED' && r.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(r.id, 'SEATED')}
                          className="px-2.5 py-1 rounded-lg bg-[#008A36] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {isHi ? 'टेबल दें' : 'Seat Guest'}
                        </button>
                      )}
                      {r.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(r.id, 'CANCELLED')}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-rose-600 text-[11px] font-semibold cursor-pointer"
                        >
                          {isHi ? 'रद्द करें' : 'Cancel'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {reservations.length === 0 && (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-400">{isHi ? 'कोई बुकिंग नहीं मिली।' : 'No reservations found.'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-[#071D35]">{isHi ? 'नई टेबल बुकिंग' : 'New Table Reservation'}</h3>
                <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={isHi ? 'अतिथि का नाम *' : 'Guest Name *'} className="px-3 py-2 rounded-xl border border-slate-200" />
                <input required value={customerMobile} onChange={(e) => setCustomerMobile(e.target.value)} placeholder={isHi ? 'मोबाइल नंबर *' : 'Mobile Number *'} className="px-3 py-2 rounded-xl border border-slate-200" />
                <input required type="date" value={reservationDate} onChange={(e) => setReservationDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200" />
                <input required type="time" value={timeSlot} onChange={(e) => setTimeSlot(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200" />
                <input type="number" min="1" value={guestCount} onChange={(e) => setGuestCount(e.target.value)} placeholder={isHi ? 'मेहमान' : 'Guests'} className="px-3 py-2 rounded-xl border border-slate-200" />
                <select value={tableId} onChange={(e) => setTableId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                  <option value="">{isHi ? 'टेबल चुनें (वैकल्पिक)' : 'Assign Table (Optional)'}</option>
                  {tables.map((t) => (
                    <option key={t.id} value={t.id}>{isHi ? 'टेबल' : 'Table'} {t.tableNumber} ({t.capacity} {isHi ? 'सीटें' : 'seats'})</option>
                  ))}
                </select>
                <select value={status} onChange={(e) => setStatus(e.target.value as any)} className="col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                  <option value="CONFIRMED">{isHi ? 'कन्फर्म बुकिंग' : 'Confirmed Booking'}</option>
                  <option value="WAITLIST">{isHi ? 'प्रतीक्षा सूची (Waitlist)' : 'Waiting List'}</option>
                </select>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer">{isHi ? 'बुकिंग सहेजें' : 'Save Booking'}</button>
            </form>
          </div>
        )}
      </div>
    </RestaurantGuard>
  );
}
