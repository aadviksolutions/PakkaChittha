'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  BookOpen,
  Plus,
  Upload,
  Download,
  Edit2,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';

export default function RestaurantMenuPage() {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [loading, setLoading] = useState(true);

  // Item Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [kitchenStationId, setKitchenStationId] = useState('');
  const [dietaryType, setDietaryType] = useState<'VEG' | 'NON_VEG' | 'EGG' | 'VEGAN'>('VEG');
  const [sellingPrice, setSellingPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [taxRate, setTaxRate] = useState('5');
  const [hsnCode, setHsnCode] = useState('996331');
  const [description, setDescription] = useState('');
  const [variantsText, setVariantsText] = useState(''); // e.g. Half:140, Full:240
  const [addonsText, setAddonsText] = useState('');     // e.g. Extra Cheese:40, Butter:25
  const [isCombo, setIsCombo] = useState(false);

  // Category Modal
  const [showCatModal, setShowCatModal] = useState(false);
  const [catName, setCatName] = useState('');

  const loadMenu = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/restaurant/menu', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setCategories(json.categories || []);
        setItems(json.items || []);
        setStations(json.stations || []);
      }
    } catch {
      toast.error('Failed to load menu');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const parseKeyValueList = (raw: string) => {
    if (!raw.trim()) return null;
    return raw
      .split(',')
      .map((pair) => {
        const [k, v] = pair.split(':').map((s) => s.trim());
        if (!k) return null;
        return { name: k, price: Number(v) || 0 };
      })
      .filter(Boolean);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const method = editingItem ? 'PUT' : 'POST';
      const res = await fetch('/api/restaurant/menu', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingItem?.id,
          name,
          shortCode: shortCode || null,
          categoryId: categoryId || null,
          kitchenStationId: kitchenStationId || null,
          dietaryType,
          sellingPrice: Number(sellingPrice) || 0,
          costPrice: Number(costPrice) || 0,
          taxRate: Number(taxRate) || 0,
          hsnCode,
          description: description || null,
          isCombo,
          variants: parseKeyValueList(variantsText),
          addons: parseKeyValueList(addonsText),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save item');
      toast.success(editingItem ? 'Menu item updated' : 'Menu item added');
      setShowItemModal(false);
      setEditingItem(null);
      loadMenu();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/restaurant/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'CATEGORY', name: catName }),
    });
    if (res.ok) {
      toast.success('Category added');
      setCatName('');
      setShowCatModal(false);
      loadMenu();
    }
  };

  const toggleOutOfStock = async (item: any) => {
    await fetch('/api/restaurant/menu', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, isOutOfStock: !item.isOutOfStock, isAvailable: item.isOutOfStock }),
    });
    loadMenu();
  };

  const handleDownloadCsvTemplate = () => {
    const csvContent = [
      'Name,Category,DietaryType,SellingPrice,CostPrice,TaxRate',
      'Paneer Butter Masala,Main Course,VEG,260,95,5',
      'Chicken Biryani,Biryani & Rice,NON_VEG,320,120,5',
      'Masala Chai,Beverages,VEG,30,10,5',
      'Egg Curry,Main Course,EGG,180,65,5',
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'PakkaChittha_Menu_Bulk_Template.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Menu CSV template downloaded!');
  };

  const handleBulkCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        toast.error('CSV/Excel export must have header row + data rows (Name,Category,DietaryType,SellingPrice,CostPrice,TaxRate)');
        return;
      }
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.trim());
        return {
          name: cols[0],
          category: cols[1] || 'Main Course',
          dietaryType: cols[2] || 'VEG',
          sellingPrice: Number(cols[3]) || 0,
          costPrice: Number(cols[4]) || 0,
          taxRate: Number(cols[5] ?? 5),
        };
      });

      const res = await fetch('/api/restaurant/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'BULK_IMPORT', rows }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(`Imported ${json.imported} menu items!`);
        loadMenu();
      }
    } catch {
      toast.error('Failed to import menu file');
    } finally {
      e.target.value = '';
    }
  };

  const openEditModal = (item: any) => {
    setEditingItem(item);
    setName(item.name);
    setShortCode(item.shortCode || '');
    setCategoryId(item.categoryId || '');
    setKitchenStationId(item.kitchenStationId || '');
    setDietaryType(item.dietaryType);
    setSellingPrice(String(item.sellingPrice));
    setCostPrice(String(item.costPrice));
    setTaxRate(String(item.taxRate));
    setHsnCode(item.hsnCode || '996331');
    setDescription(item.description || '');
    setIsCombo(Boolean(item.isCombo));
    setVariantsText(
      Array.isArray(item.variants)
        ? item.variants.map((v: any) => `${v.name}:${v.price}`).join(', ')
        : ''
    );
    setAddonsText(
      Array.isArray(item.addons)
        ? item.addons.map((a: any) => `${a.name}:${a.price}`).join(', ')
        : ''
    );
    setShowItemModal(true);
  };

  const visibleItems = items.filter((i) => selectedCat === 'ALL' || i.categoryId === selectedCat);

  return (
    <RestaurantGuard>
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[#071D35]">Menu Management &amp; Combos</h1>
            <p className="text-xs text-slate-500">Manage Veg/Non-Veg items, Half/Full variants, Add-ons, GST rates &amp; bulk CSV/Excel import</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileInputRef} type="file" accept=".csv" onChange={handleBulkCsvUpload} className="hidden" />
            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#173653] hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              title="Download sample CSV format for bulk menu upload"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV Format</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Bulk Import CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCatModal(true)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              + Category
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setName('');
                setSellingPrice('');
                setCostPrice('');
                setVariantsText('');
                setAddonsText('');
                setShowItemModal(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Dish</span>
            </button>
          </div>
        </div>

        {/* Category Filter */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCat('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
              selectedCat === 'ALL' ? 'bg-[#173653] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            All ({items.length})
          </button>
          {categories.map((c) => {
            const count = items.filter((i) => i.categoryId === c.id).length;
            const isSelected = selectedCat === c.id;
            return (
              <div
                key={c.id}
                className={`inline-flex items-center rounded-xl text-xs font-semibold shrink-0 border ${
                  isSelected
                    ? 'bg-[#173653] text-white border-[#173653]'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedCat(c.id)}
                  className="px-3 py-1.5 cursor-pointer"
                >
                  {c.name} ({count})
                </button>
                <button
                  type="button"
                  title={`Delete category "${c.name}"`}
                  onClick={async () => {
                    if (!confirm(`Delete category "${c.name}"?`)) return;
                    const res = await fetch(`/api/restaurant/menu?id=${c.id}&entity=CATEGORY`, {
                      method: 'DELETE',
                    });
                    if (res.ok) {
                      toast.success(`Category "${c.name}" deleted`);
                      if (selectedCat === c.id) setSelectedCat('ALL');
                      loadMenu();
                    } else {
                      toast.error('Failed to delete category');
                    }
                  }}
                  className={`pr-2 pl-0.5 py-1.5 rounded-r-xl cursor-pointer transition-colors ${
                    isSelected
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-400 hover:text-rose-600'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Menu Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">Dish / Item</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Selling Price</th>
                  <th className="p-3">Cost / GST</th>
                  <th className="p-3">Availability</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-50/70">
                    <td className="p-3">
                      <p className="font-bold text-slate-900">{it.name}</p>
                      {Array.isArray(it.variants) && it.variants.length > 0 && (
                        <p className="text-[10.5px] text-slate-500">
                          Variants: {it.variants.map((v: any) => `${v.name} (₹${v.price})`).join(', ')}
                        </p>
                      )}
                    </td>
                    <td className="p-3 text-slate-600">{it.category?.name || 'General'}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        it.dietaryType === 'VEG' || it.dietaryType === 'VEGAN'
                          ? 'bg-emerald-50 text-emerald-700'
                          : it.dietaryType === 'EGG'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}>
                        {it.dietaryType}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-[#071D35] tabular-nums">₹{it.sellingPrice}</td>
                    <td className="p-3 text-slate-600 tabular-nums">₹{it.costPrice} • {it.taxRate}% GST</td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => toggleOutOfStock(it)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          it.isOutOfStock
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {it.isOutOfStock ? 'Out of Stock' : 'In Stock'}
                      </button>
                    </td>
                    <td className="p-3 text-right space-x-1">
                      <button type="button" onClick={() => openEditModal(it)} className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (confirm('Delete this dish?')) {
                            await fetch(`/api/restaurant/menu?id=${it.id}`, { method: 'DELETE' });
                            loadMenu();
                          }
                        }}
                        className="p-1.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {visibleItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">No menu items yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add/Edit Dish Modal */}
        {showItemModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form onSubmit={handleSaveItem} className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-[#071D35]">{editingItem ? 'Edit Menu Item' : 'Add New Menu Item'}</h3>
                <button type="button" onClick={() => setShowItemModal(false)} className="text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Dish Name *</label>
                  <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Paneer Butter Masala" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Category</label>
                  <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                    <option value="">Uncategorized</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Dietary Classification</label>
                  <select value={dietaryType} onChange={(e) => setDietaryType(e.target.value as any)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                    <option value="VEG">Veg</option>
                    <option value="NON_VEG">Non-Veg</option>
                    <option value="EGG">Egg</option>
                    <option value="VEGAN">Vegan</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Selling Price (₹) *</label>
                  <input required type="number" step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Cost Price (₹)</label>
                  <input type="number" step="0.01" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">GST Rate (%)</label>
                  <input type="number" step="0.5" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Kitchen Station</label>
                  <select value={kitchenStationId} onChange={(e) => setKitchenStationId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                    <option value="">Default Kitchen</option>
                    {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Variants (Optional, format: Half:140, Full:240)</label>
                  <input value={variantsText} onChange={(e) => setVariantsText(e.target.value)} placeholder="Half:140, Full:240" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div className="col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Add-ons / Toppings (Optional, format: Extra Cheese:40, Butter:25)</label>
                  <input value={addonsText} onChange={(e) => setAddonsText(e.target.value)} placeholder="Extra Cheese:40, Extra Butter:25" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer">
                {editingItem ? 'Update Dish' : 'Save Dish'}
              </button>
            </form>
          </div>
        )}

        {/* Add Category Modal */}
        {showCatModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form onSubmit={handleSaveCategory} className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#071D35]">Add Menu Category</h3>
                <button type="button" onClick={() => setShowCatModal(false)} className="text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <input required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="e.g. Starters, Main Course, Beverages" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer">Create Category</button>
            </form>
          </div>
        )}
      </div>
    </RestaurantGuard>
  );
}
