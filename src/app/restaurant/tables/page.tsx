'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  LayoutGrid,
  Plus,
  Users,
  Edit2,
  Trash2,
  ArrowRightLeft,
  Merge,
  UtensilsCrossed,
  RefreshCw,
  X,
} from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n/context';

export default function RestaurantTablesPage() {
  const toast = useToast();
  const { locale } = useTranslation();
  const isHi = locale === 'hi';
  const [floors, setFloors] = useState<any[]>([]);
  const [tables, setTables] = useState<any[]>([]);
  const [selectedFloor, setSelectedFloor] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  // Add/Edit Table Modal
  const [showTableModal, setShowTableModal] = useState(false);
  const [editingTable, setEditingTable] = useState<any | null>(null);
  const [tableNumber, setTableNumber] = useState('');
  const [tableName, setTableName] = useState('');
  const [capacity, setCapacity] = useState('4');
  const [floorId, setFloorId] = useState('');
  const [waiterName, setWaiterName] = useState('');

  // Add Floor Modal
  const [newFloorName, setNewFloorName] = useState('');
  const [showFloorModal, setShowFloorModal] = useState(false);

  // Transfer Order Modal
  const [transferSource, setTransferSource] = useState<any | null>(null);
  const [transferTargetTableId, setTransferTargetTableId] = useState('');

  const loadTables = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/restaurant/tables', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setFloors(json.floors || []);
        setTables(json.tables || []);
        if (json.floors?.length > 0 && !floorId) {
          setFloorId(json.floors[0].id);
        }
      }
    } catch {
      toast.error(isHi ? 'टेबल्स लोड करने में त्रुटि' : 'Failed to load tables');
    } finally {
      setLoading(false);
    }
  }, [toast, floorId]);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const method = editingTable ? 'PUT' : 'POST';
      const res = await fetch('/api/restaurant/tables', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingTable?.id,
          tableNumber,
          name: tableName || null,
          capacity: Number(capacity) || 4,
          floorId: floorId || null,
          assignedWaiterName: waiterName || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save table');
      toast.success(editingTable ? (isHi ? 'टेबल अपडेट हुई' : 'Table updated') : (isHi ? 'टेबल बन गई' : 'Table created'));
      setShowTableModal(false);
      setEditingTable(null);
      setTableNumber('');
      setTableName('');
      loadTables();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSaveFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'FLOOR', name: newFloorName }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to add floor');
      toast.success(isHi ? 'फ्लोर जोड़ा गया' : 'Floor added');
      setNewFloorName('');
      setShowFloorModal(false);
      loadTables();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        toast.success(isHi ? `टेबल स्थिति ${status} पर सेट हुई` : `Table status set to ${status}`);
        loadTables();
      }
    } catch {}
  };

  const handleTransferOrder = async () => {
    if (!transferSource?.activeOrder || !transferTargetTableId) return;
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'TRANSFER_ORDER',
          fromTableId: transferSource.id,
          toTableId: transferTargetTableId,
          orderId: transferSource.activeOrder.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Transfer failed');
      toast.success(isHi ? 'ऑर्डर नई टेबल पर शिफ्ट हो गया' : 'Order transferred to new table');
      setTransferSource(null);
      loadTables();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDeleteTable = async (id: string) => {
    if (!confirm(isHi ? 'क्या यह टेबल हटाएं?' : 'Remove this table?')) return;
    await fetch(`/api/restaurant/tables?id=${id}`, { method: 'DELETE' });
    loadTables();
  };

  const visibleTables = tables.filter((t) => selectedFloor === 'ALL' || t.floorId === selectedFloor);

  const statusBadge = (status: string) => {
    switch (status) {
      case 'OCCUPIED':
        return 'bg-rose-50 border-rose-300 text-rose-800';
      case 'RESERVED':
        return 'bg-amber-50 border-amber-300 text-amber-800';
      case 'CLEANING':
        return 'bg-blue-50 border-blue-300 text-blue-800';
      default:
        return 'bg-emerald-50 border-emerald-300 text-emerald-800';
    }
  };

  return (
    <RestaurantGuard>
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[#071D35]">{isHi ? 'टेबल्स व फ्लोर लेआउट' : 'Tables & Floor Layout'}</h1>
            <p className="text-xs text-slate-500">{isHi ? 'फ्लोर, टेबल स्थिति, वेटर असाइनमेंट और ऑर्डर ट्रांसफर प्रबंधित करें' : 'Manage floors, table statuses, waiter assignments & order transfers'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFloorModal(true)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isHi ? '+ फ्लोर जोड़ें' : '+ Add Floor'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingTable(null);
                setTableNumber('');
                setTableName('');
                setCapacity('4');
                setShowTableModal(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isHi ? 'टेबल जोड़ें' : 'Add Table'}</span>
            </button>
          </div>
        </div>

        {/* Floor Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedFloor('ALL')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              selectedFloor === 'ALL' ? 'bg-[#173653] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {isHi ? 'सभी फ्लोर' : 'All Floors'} ({tables.length})
          </button>
          {floors.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFloor(f.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                selectedFloor === f.id ? 'bg-[#173653] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {f.name}
            </button>
          ))}
        </div>

        {/* Visual Floor Grid */}
        {visibleTables.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500">
            {isHi ? 'इस फ्लोर पर अभी कोई टेबल नहीं है। डाइनिंग लेआउट बनाने के लिए "+ टेबल जोड़ें" पर क्लिक करें।' : <>No tables created on this floor yet. Click <strong>+ Add Table</strong> to set up your dining layout.</>}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {visibleTables.map((t) => (
              <div
                key={t.id}
                className={`rounded-2xl border-2 p-4 space-y-3 bg-white transition-all ${statusBadge(t.status)}`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-[#071D35]">{isHi ? 'टेबल' : 'Table'} {t.tableNumber}</span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white/80 border border-current">
                        {t.status}
                      </span>
                    </div>
                    {t.name && <p className="text-xs text-slate-600">{t.name}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTable(t);
                        setTableNumber(t.tableNumber);
                        setTableName(t.name || '');
                        setCapacity(String(t.capacity));
                        setFloorId(t.floorId || '');
                        setWaiterName(t.assignedWaiterName || '');
                        setShowTableModal(true);
                      }}
                      className="p-1.5 rounded-lg bg-white/80 hover:bg-white text-slate-600 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTable(t.id)}
                      className="p-1.5 rounded-lg bg-white/80 hover:bg-white text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {t.capacity} {isHi ? 'सीटें' : 'Seats'}
                  </span>
                  <span>{t.floor?.name || (isHi ? 'मुख्य डाइनिंग' : 'Main Dining')}</span>
                </div>

                {t.assignedWaiterName && (
                  <p className="text-[11px] text-slate-700 font-medium">{isHi ? 'वेटर:' : 'Waiter:'} {t.assignedWaiterName}</p>
                )}

                {t.activeOrder ? (
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5">
                    <div className="flex justify-between font-bold text-[#071D35]">
                      <span>{t.activeOrder.orderNumber}</span>
                      <span>₹{t.activeOrder.total}</span>
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <Link
                        href="/restaurant/pos"
                        className="flex-1 text-center py-1 rounded-lg bg-[#173653] text-white text-[11px] font-semibold"
                      >
                        {isHi ? 'POS खोलें' : 'Open POS'}
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setTransferSource(t);
                          setTransferTargetTableId('');
                        }}
                        className="px-2 py-1 rounded-lg border border-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        title={isHi ? 'टेबल बदलें' : 'Transfer Table'}
                      >
                        <ArrowRightLeft className="w-3 h-3" />
                        <span>{isHi ? 'शिफ्ट' : 'Shift'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 pt-1">
                    <select
                      value={t.status}
                      onChange={(e) => handleStatusChange(t.id, e.target.value)}
                      className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
                    >
                      <option value="AVAILABLE">{isHi ? 'खाली (Available)' : 'Available'}</option>
                      <option value="OCCUPIED">{isHi ? 'व्यस्त (Occupied)' : 'Occupied'}</option>
                      <option value="RESERVED">{isHi ? 'आरक्षित (Reserved)' : 'Reserved'}</option>
                      <option value="CLEANING">{isHi ? 'सफाई (Cleaning)' : 'Cleaning'}</option>
                    </select>
                    <Link
                      href="/restaurant/pos"
                      className="px-2.5 py-1.5 rounded-lg bg-[#173653] text-white text-[11px] font-semibold"
                    >
                      {isHi ? 'ऑर्डर' : 'Order'}
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Create/Edit Table Modal */}
        {showTableModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form onSubmit={handleSaveTable} className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-[#071D35]">{editingTable ? (isHi ? 'टेबल संपादित करें' : 'Edit Table') : (isHi ? 'नई टेबल जोड़ें' : 'Add New Table')}</h3>
                <button type="button" onClick={() => setShowTableModal(false)} className="text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">{isHi ? 'टेबल नंबर *' : 'Table Number *'}</label>
                  <input required value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} placeholder="e.g. T1" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">{isHi ? 'सीटिंग क्षमता' : 'Seating Capacity'}</label>
                  <input type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div className="col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">{isHi ? 'कस्टम नाम (वैकल्पिक)' : 'Custom Name (Optional)'}</label>
                  <input value={tableName} onChange={(e) => setTableName(e.target.value)} placeholder={isHi ? 'जैसे: विंडो बूथ / फैमिली कॉर्नर' : 'e.g. Window Booth / Family Corner'} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">{isHi ? 'फ्लोर / क्षेत्र' : 'Floor / Area'}</label>
                  <select value={floorId} onChange={(e) => setFloorId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                    {floors.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">{isHi ? 'नियुक्त वेटर' : 'Assigned Waiter'}</label>
                  <input value={waiterName} onChange={(e) => setWaiterName(e.target.value)} placeholder={isHi ? 'जैसे: राजू' : 'e.g. Raju'} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer">
                {editingTable ? (isHi ? 'टेबल अपडेट करें' : 'Update Table') : (isHi ? 'टेबल बनाएं' : 'Create Table')}
              </button>
            </form>
          </div>
        )}

        {/* Add Floor Modal */}
        {showFloorModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form onSubmit={handleSaveFloor} className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#071D35]">{isHi ? 'फ्लोर / सेक्शन जोड़ें' : 'Add Floor / Section'}</h3>
                <button type="button" onClick={() => setShowFloorModal(false)} className="text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <input required value={newFloorName} onChange={(e) => setNewFloorName(e.target.value)} placeholder={isHi ? 'जैसे: रूफटॉप / AC हॉल / गार्डन' : 'e.g. Rooftop / AC Hall / Garden'} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer">{isHi ? 'फ्लोर सहेजें' : 'Save Floor'}</button>
            </form>
          </div>
        )}

        {/* Transfer Order Modal */}
        {transferSource && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-3 shadow-xl">
              <h3 className="text-sm font-bold text-[#071D35]">{isHi ? 'ऑर्डर ट्रांसफर करें' : 'Transfer Order'} {transferSource.activeOrder?.orderNumber}</h3>
              <p className="text-xs text-slate-500">{isHi ? `टेबल ${transferSource.tableNumber} से:` : `From Table ${transferSource.tableNumber} to:`}</p>
              <select value={transferTargetTableId} onChange={(e) => setTransferTargetTableId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs">
                <option value="">{isHi ? '-- गंतव्य टेबल चुनें --' : '-- Choose Destination Table --'}</option>
                {tables.filter((x) => x.id !== transferSource.id && x.status === 'AVAILABLE').map((x) => (
                  <option key={x.id} value={x.id}>{isHi ? 'टेबल' : 'Table'} {x.tableNumber} ({x.capacity} {isHi ? 'सीटें' : 'seats'})</option>
                ))}
              </select>
              <div className="flex gap-2">
                <button type="button" onClick={() => setTransferSource(null)} className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer">{isHi ? 'रद्द करें' : 'Cancel'}</button>
                <button type="button" onClick={handleTransferOrder} className="flex-1 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer">{isHi ? 'ट्रांसफर करें' : 'Transfer'}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </RestaurantGuard>
  );
}
