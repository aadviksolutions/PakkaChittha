'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Plus,
  Edit2,
  Trash2,
  X,
  RefreshCw,
} from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n/context';

export default function RestaurantRecipesPage() {
  const toast = useToast();
  const { locale } = useTranslation();
  const isHi = locale === 'hi';

  const [materials, setMaterials] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'MATERIALS' | 'RECIPES' | 'MOVEMENTS'>('MATERIALS');

  // Add / Edit Raw Material Modal
  const [showMatModal, setShowMatModal] = useState(false);
  const [editingMat, setEditingMat] = useState<any | null>(null);
  const [matName, setMatName] = useState('');
  const [baseUnit, setBaseUnit] = useState('g');
  const [displayUnit, setDisplayUnit] = useState('kg');
  const [conversionFactor, setConversionFactor] = useState('1000');
  const [openingStockDisplay, setOpeningStockDisplay] = useState('10');
  const [lowStockAlertDisplay, setLowStockAlertDisplay] = useState('2');
  const [costPerDisplayUnit, setCostPerDisplayUnit] = useState('300');
  const [savingMat, setSavingMat] = useState(false);

  // Adjust / Wastage Modal
  const [adjustMat, setAdjustMat] = useState<any | null>(null);
  const [adjustType, setAdjustType] = useState<'PURCHASE' | 'WASTAGE' | 'ADJUSTMENT'>('PURCHASE');
  const [adjustQtyDisplay, setAdjustQtyDisplay] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);

  // Recipe Builder State
  const [selectedMenuId, setSelectedMenuId] = useState('');
  const [recipeLines, setRecipeLines] = useState<Array<{ rawMaterialId: string; quantityRequired: string }>>([]);
  const [savingRecipe, setSavingRecipe] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [matRes, menuRes] = await Promise.all([
        fetch('/api/restaurant/raw-materials', { cache: 'no-store' }),
        fetch('/api/restaurant/menu', { cache: 'no-store' }),
      ]);
      const [matJson, menuJson] = await Promise.all([matRes.json(), menuRes.json()]);
      if (matJson.success) {
        setMaterials(matJson.materials || []);
        setMovements(matJson.movements || []);
        setRecipes(matJson.recipes || []);
      }
      if (menuJson.success) {
        const itemsList = menuJson.items || [];
        setMenuItems(itemsList);
        setSelectedMenuId((prev) => prev || (itemsList[0]?.id ?? ''));
      }
    } catch {
      toast.error(isHi ? 'कच्चा माल और रेसिपी लोड करने में त्रुटि' : 'Failed to load raw materials & recipes');
    } finally {
      setLoading(false);
    }
  }, [toast, isHi]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedMenuId) {
      setRecipeLines([]);
      return;
    }
    const existing = recipes.filter((r) => r.menuItemId === selectedMenuId && !r.variantName);
    setRecipeLines(
      existing.map((r) => ({
        rawMaterialId: r.rawMaterialId,
        quantityRequired: String(r.quantityRequired),
      }))
    );
  }, [selectedMenuId, recipes]);

  const openAddMaterial = () => {
    setEditingMat(null);
    setMatName('');
    setBaseUnit('g');
    setDisplayUnit('kg');
    setConversionFactor('1000');
    setOpeningStockDisplay('10');
    setLowStockAlertDisplay('2');
    setCostPerDisplayUnit('300');
    setShowMatModal(true);
  };

  const openEditMaterial = (m: any) => {
    setEditingMat(m);
    setMatName(m.name);
    setBaseUnit(m.baseUnit || 'g');
    setDisplayUnit(m.displayUnit || 'kg');
    setConversionFactor(String(m.conversionFactor || 1000));
    setLowStockAlertDisplay(String(Number(((m.lowStockAlert || 0) / (m.conversionFactor || 1)).toFixed(2))));
    setCostPerDisplayUnit(String(Number(((m.costPerBaseUnit || 0) * (m.conversionFactor || 1)).toFixed(2))));
    setShowMatModal(true);
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingMat(true);
      const isEdit = Boolean(editingMat);
      const res = await fetch('/api/restaurant/raw-materials', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingMat?.id,
          name: matName,
          baseUnit,
          displayUnit,
          conversionFactor: Number(conversionFactor) || 1000,
          openingStockDisplay: isEdit ? undefined : Number(openingStockDisplay) || 0,
          lowStockAlertDisplay: Number(lowStockAlertDisplay) || 1,
          costPerDisplayUnit: Number(costPerDisplayUnit) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save raw material');
      toast.success(
        isEdit
          ? isHi
            ? 'कच्चा माल अपडेट हो गया'
            : 'Raw material updated'
          : isHi
          ? 'कच्चा माल जोड़ा गया'
          : 'Raw material added'
      );
      setShowMatModal(false);
      setEditingMat(null);
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingMat(false);
    }
  };

  const handleDeleteMaterial = async (m: any) => {
    const msg = isHi
      ? `क्या आप "${m.name}" को हटाना चाहते हैं?`
      : `Remove raw material "${m.name}"?`;
    if (!confirm(msg)) return;
    try {
      const res = await fetch(`/api/restaurant/raw-materials?id=${m.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to remove');
      toast.success(isHi ? 'कच्चा माल हटाया गया' : 'Raw material removed');
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustMat) return;
    try {
      setSavingAdjust(true);
      const res = await fetch('/api/restaurant/raw-materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADJUST_STOCK',
          rawMaterialId: adjustMat.id,
          type: adjustType,
          quantityDisplay: Number(adjustQtyDisplay) || 0,
          reason: adjustReason || adjustType,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to adjust stock');
      toast.success(isHi ? 'स्टॉक अपडेट हो गया' : 'Stock updated');
      setAdjustMat(null);
      setAdjustQtyDisplay('');
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleSaveRecipe = async () => {
    if (!selectedMenuId) return;
    try {
      setSavingRecipe(true);
      const res = await fetch('/api/restaurant/raw-materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_RECIPE',
          menuItemId: selectedMenuId,
          ingredients: recipeLines
            .filter((l) => l.rawMaterialId && Number(l.quantityRequired) > 0)
            .map((l) => ({
              rawMaterialId: l.rawMaterialId,
              quantityRequired: Number(l.quantityRequired),
            })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save recipe');
      toast.success(
        isHi
          ? `रेसिपी सेव हुई! अनुमानित फूड कॉस्ट: ₹${json.totalRecipeCost}`
          : `Recipe saved! Auto-calculated Food Cost: ₹${json.totalRecipeCost}`
      );
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingRecipe(false);
    }
  };

  const handleRemoveRecipe = async () => {
    if (!selectedMenuId) return;
    const dishName = menuItems.find((m) => m.id === selectedMenuId)?.name || '';
    const msg = isHi
      ? `क्या आप "${dishName}" की पूरी रेसिपी हटाना चाहते हैं?`
      : `Remove entire recipe for "${dishName}"?`;
    if (!confirm(msg)) return;
    try {
      const res = await fetch(`/api/restaurant/raw-materials?id=${selectedMenuId}&entity=RECIPE`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to remove recipe');
      toast.success(isHi ? 'रेसिपी हटाई गई' : 'Recipe removed');
      setRecipeLines([]);
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const selectedMenuRecipeCost = recipeLines.reduce((sum, l) => {
    const mat = materials.find((m) => m.id === l.rawMaterialId);
    const qty = Number(l.quantityRequired) || 0;
    return sum + qty * (mat?.costPerBaseUnit || 0);
  }, 0);

  return (
    <RestaurantGuard>
      <div className="space-y-4">
        {/* Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[#071D35]">
              {isHi ? 'रेसिपी और कच्चा माल इन्वेंट्री' : 'Recipes & Raw Material Inventory'}
            </h1>
            <p className="text-xs text-slate-500">
              {isHi
                ? 'सामग्री स्टॉक, यूनिट कन्वर्ज़न (kg/g, L/ml), ऑर्डर पर ऑटो-कटौती और वेस्टेज लॉग्स'
                : 'Ingredient stock, unit conversions (kg/g, L/ml), automatic order deduction & wastage logs'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              title={isHi ? 'रीफ्रेश करें' : 'Refresh'}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={openAddMaterial}
              className="px-4 py-2 rounded-xl bg-[#173653] hover:bg-[#071D35] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isHi ? 'कच्चा माल जोड़ें' : 'Add Raw Material'}</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            {
              id: 'MATERIALS',
              label: isHi ? `कच्चा माल (${materials.length})` : `Raw Materials (${materials.length})`,
            },
            {
              id: 'RECIPES',
              label: isHi ? 'डिश रेसिपी बिल्डर' : 'Dish Recipe Builder',
            },
            {
              id: 'MOVEMENTS',
              label: isHi ? 'स्टॉक व वेस्टेज लॉग्स' : 'Stock & Wastage Logs',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                activeTab === tab.id ? 'bg-[#173653] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: RAW MATERIALS */}
        {activeTab === 'MATERIALS' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-3">{isHi ? 'सामग्री' : 'Ingredient'}</th>
                    <th className="p-3">{isHi ? 'उपलब्ध स्टॉक' : 'Available Stock'}</th>
                    <th className="p-3">{isHi ? 'बेस यूनिट स्टॉक' : 'Base Unit Stock'}</th>
                    <th className="p-3">{isHi ? 'लागत / यूनिट' : 'Cost / Unit'}</th>
                    <th className="p-3">{isHi ? 'लो अलर्ट' : 'Low Alert'}</th>
                    <th className="p-3 text-right">{isHi ? 'क्रियाएं' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {materials.map((m) => {
                    const dispStock = (m.currentStock / (m.conversionFactor || 1)).toFixed(2);
                    const dispAlert = (m.lowStockAlert / (m.conversionFactor || 1)).toFixed(2);
                    const isLow = m.currentStock <= m.lowStockAlert;
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="p-3 font-bold text-slate-900">{m.name}</td>
                        <td className="p-3">
                          <span className={`font-bold tabular-nums ${isLow ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {dispStock} {m.displayUnit}
                          </span>
                          {isLow && (
                            <span className="ml-2 text-[10px] font-bold bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded">
                              {isHi ? 'कम' : 'LOW'}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-slate-500 font-mono">
                          {m.currentStock} {m.baseUnit}
                        </td>
                        <td className="p-3 text-slate-600 tabular-nums">
                          ₹{(m.costPerBaseUnit * (m.conversionFactor || 1)).toFixed(2)} / {m.displayUnit}
                        </td>
                        <td className="p-3 text-slate-500">
                          {dispAlert} {m.displayUnit}
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustMat(m);
                                setAdjustType('PURCHASE');
                                setAdjustQtyDisplay('');
                                setAdjustReason('');
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              {isHi ? 'स्टॉक / वेस्टेज' : 'Stock / Wastage'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditMaterial(m)}
                              title={isHi ? 'संपादित करें' : 'Edit'}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMaterial(m)}
                              title={isHi ? 'हटाएं' : 'Remove'}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {materials.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        {isHi ? 'अभी कोई कच्चा माल नहीं जोड़ा गया है।' : 'No raw materials added yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: RECIPE BUILDER */}
        {activeTab === 'RECIPES' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#071D35]">
                  {isHi ? 'डिश रेसिपी व ऑटो-स्टॉक कटौती सेट करें' : 'Configure Dish Recipe & Auto-Deduction'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isHi
                    ? 'उदाहरण: 1 पनीर बटर मसाला = 100g पनीर। 10 प्लेट बेचने पर 1 kg पनीर अपने आप कम हो जाएगा!'
                    : 'Example: 1 Paneer Butter Masala = 100g Paneer. Selling 10 plates auto-deducts 1 kg!'}
                </p>
              </div>
              {menuItems.length > 0 && (
                <select
                  value={selectedMenuId}
                  onChange={(e) => setSelectedMenuId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                >
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (₹{m.sellingPrice})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {menuItems.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  {isHi ? 'रेसिपी बनाने के लिए पहले मेनू में डिश जोड़ें।' : 'Add dishes in Menu Management first to link recipes.'}
                </p>
                <Link
                  href="/restaurant/menu"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isHi ? 'मेनू आइटम जोड़ें' : 'Add Menu Items'}</span>
                </Link>
              </div>
            ) : materials.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  {isHi ? 'रेसिपी बनाने के लिए पहले कच्चा माल जोड़ें।' : 'Add raw materials first to build recipes.'}
                </p>
                <button
                  type="button"
                  onClick={openAddMaterial}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isHi ? 'कच्चा माल जोड़ें' : 'Add Raw Material'}</span>
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  {recipeLines.map((line, idx) => {
                    const mat = materials.find((m) => m.id === line.rawMaterialId);
                    return (
                      <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                        <select
                          value={line.rawMaterialId}
                          onChange={(e) => {
                            const copy = [...recipeLines];
                            copy[idx].rawMaterialId = e.target.value;
                            setRecipeLines(copy);
                          }}
                          className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                        >
                          <option value="">
                            {isHi ? '-- कच्चा माल चुनें --' : '-- Select Raw Material --'}
                          </option>
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.baseUnit})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          value={line.quantityRequired}
                          onChange={(e) => {
                            const copy = [...recipeLines];
                            copy[idx].quantityRequired = e.target.value;
                            setRecipeLines(copy);
                          }}
                          placeholder={`${isHi ? 'मात्रा' : 'Qty'} (${mat?.baseUnit || 'g'})`}
                          className="w-32 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                        />
                        <span className="text-xs font-semibold text-slate-500 w-10">
                          {mat?.baseUnit || 'g'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRecipeLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title={isHi ? 'सामग्री हटाएं' : 'Remove Ingredient'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      setRecipeLines((prev) => [
                        ...prev,
                        { rawMaterialId: materials[0]?.id || '', quantityRequired: '100' },
                      ])
                    }
                    className="text-xs font-semibold text-[#2878CE] hover:underline cursor-pointer"
                  >
                    + {isHi ? 'सामग्री जोड़ें' : 'Add Ingredient'}
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-semibold text-slate-600">
                    {isHi ? 'अनुमानित रेसिपी लागत:' : 'Estimated Recipe Cost:'}{' '}
                    <span className="text-[#071D35] font-bold">₹{selectedMenuRecipeCost.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {recipes.some((r) => r.menuItemId === selectedMenuId) && (
                      <button
                        type="button"
                        onClick={handleRemoveRecipe}
                        className="px-4 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                      >
                        {isHi ? 'रेसिपी हटाएं' : 'Remove Recipe'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingRecipe}
                      onClick={handleSaveRecipe}
                      className="px-5 py-2.5 rounded-xl bg-[#008A36] hover:bg-[#006B2B] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {savingRecipe
                        ? isHi
                          ? 'सेव हो रहा है...'
                          : 'Saving...'
                        : isHi
                        ? 'रेसिपी सेव करें व लागत अपडेट करें'
                        : 'Save Recipe & Update Food Cost'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: STOCK & WASTAGE LOGS */}
        {activeTab === 'MOVEMENTS' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-3">{isHi ? 'समय' : 'Time'}</th>
                    <th className="p-3">{isHi ? 'सामग्री' : 'Material'}</th>
                    <th className="p-3">{isHi ? 'प्रकार' : 'Type'}</th>
                    <th className="p-3">{isHi ? 'बदलाव (बेस यूनिट)' : 'Delta (Base Unit)'}</th>
                    <th className="p-3">{isHi ? 'कारण' : 'Reason'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.map((mv) => (
                    <tr key={mv.id}>
                      <td className="p-3 text-slate-500">{new Date(mv.createdAt).toLocaleString('en-IN')}</td>
                      <td className="p-3 font-semibold text-slate-900">{mv.rawMaterial?.name}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {mv.type}
                        </span>
                      </td>
                      <td
                        className={`p-3 font-bold tabular-nums ${
                          mv.quantity >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {mv.quantity >= 0 ? `+${mv.quantity}` : mv.quantity} {mv.rawMaterial?.baseUnit}
                      </td>
                      <td className="p-3 text-slate-600">{mv.reason}</td>
                    </tr>
                  ))}
                  {movements.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400">
                        {isHi ? 'अभी कोई स्टॉक गतिविधि दर्ज नहीं है।' : 'No stock movements recorded yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Add / Edit Raw Material Modal */}
        {showMatModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveMaterial}
              className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-[#071D35]">
                  {editingMat
                    ? isHi
                      ? 'कच्चा माल संपादित करें'
                      : 'Edit Raw Material'
                    : isHi
                    ? 'कच्चा माल जोड़ें'
                    : 'Add Raw Material'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMatModal(false)}
                  className="text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">
                    {isHi ? 'सामग्री का नाम *' : 'Ingredient Name *'}
                  </label>
                  <input
                    required
                    value={matName}
                    onChange={(e) => setMatName(e.target.value)}
                    placeholder={isHi ? 'जैसे: ताज़ा पनीर / कुकिंग ऑयल' : 'e.g. Fresh Paneer / Cooking Oil'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    {isHi ? 'यूनिट' : 'Display Unit'}
                  </label>
                  <select
                    value={displayUnit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDisplayUnit(val);
                      if (val === 'kg') {
                        setBaseUnit('g');
                        setConversionFactor('1000');
                      } else if (val === 'L') {
                        setBaseUnit('ml');
                        setConversionFactor('1000');
                      } else {
                        setBaseUnit('pcs');
                        setConversionFactor('1');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <option value="kg">Kilogram (kg → g)</option>
                    <option value="L">Litre (L → ml)</option>
                    <option value="pcs">Pieces (pcs)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    {isHi ? `लागत प्रति ${displayUnit} (₹)` : `Cost per ${displayUnit} (₹)`}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={costPerDisplayUnit}
                    onChange={(e) => setCostPerDisplayUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                {!editingMat && (
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      {isHi ? `शुरुआती स्टॉक (${displayUnit})` : `Opening Stock (${displayUnit})`}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={openingStockDisplay}
                      onChange={(e) => setOpeningStockDisplay(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                )}
                <div className={editingMat ? 'col-span-2' : ''}>
                  <label className="font-semibold text-slate-700 block mb-1">
                    {isHi ? `लो स्टॉक अलर्ट (${displayUnit})` : `Low Alert (${displayUnit})`}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={lowStockAlertDisplay}
                    onChange={(e) => setLowStockAlertDisplay(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingMat}
                className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingMat
                  ? isHi
                    ? 'सेव हो रहा है...'
                    : 'Saving...'
                  : editingMat
                  ? isHi
                    ? 'कच्चा माल अपडेट करें'
                    : 'Update Raw Material'
                  : isHi
                  ? 'कच्चा माल सेव करें'
                  : 'Save Raw Material'}
              </button>
            </form>
          </div>
        )}

        {/* Adjust / Wastage Modal */}
        {adjustMat && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleAdjustStock}
              className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-3 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#071D35]">
                  {isHi ? `स्टॉक अपडेट: ${adjustMat.name}` : `Update Stock: ${adjustMat.name}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setAdjustMat(null)}
                  className="text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <select
                value={adjustType}
                onChange={(e) => setAdjustType(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              >
                <option value="PURCHASE">
                  {isHi ? 'खरीद स्टॉक जोड़ें (+)' : 'Add Purchase Stock (+)'}
                </option>
                <option value="WASTAGE">
                  {isHi ? 'वेस्टेज / खराब माल दर्ज करें (-)' : 'Record Wastage / Spoilage (-)'}
                </option>
                <option value="ADJUSTMENT">
                  {isHi ? 'मैनुअल स्टॉक एडजस्टमेंट (+/-)' : 'Manual Stock Adjustment (+/-)'}
                </option>
              </select>
              <input
                required
                type="number"
                step="0.01"
                value={adjustQtyDisplay}
                onChange={(e) => setAdjustQtyDisplay(e.target.value)}
                placeholder={
                  isHi ? `मात्रा (${adjustMat.displayUnit} में)` : `Quantity in ${adjustMat.displayUnit}`
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <input
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder={isHi ? 'कारण / सप्लायर नोट' : 'Reason / Supplier note'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="submit"
                disabled={savingAdjust}
                className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingAdjust
                  ? isHi
                    ? 'अपडेट हो रहा है...'
                    : 'Updating...'
                  : isHi
                  ? 'स्टॉक अपडेट करें'
                  : 'Update Stock'}
              </button>
            </form>
          </div>
        )}
      </div>
    </RestaurantGuard>
  );
}
