'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Package,
  Plus,
  AlertTriangle,
  Sliders,
  Trash2,
  X,
  UtensilsCrossed,
} from 'lucide-react';
import { RestaurantGuard } from '@/components/restaurant/RestaurantGuard';
import { useToast } from '@/context/ToastContext';

export default function RestaurantRecipesPage() {
  const toast = useToast();
  const [materials, setMaterials] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'MATERIALS' | 'RECIPES' | 'MOVEMENTS'>('MATERIALS');

  // Add Raw Material Modal
  const [showMatModal, setShowMatModal] = useState(false);
  const [matName, setMatName] = useState('');
  const [baseUnit, setBaseUnit] = useState('g');
  const [displayUnit, setDisplayUnit] = useState('kg');
  const [conversionFactor, setConversionFactor] = useState('1000');
  const [openingStockDisplay, setOpeningStockDisplay] = useState('10');
  const [lowStockAlertDisplay, setLowStockAlertDisplay] = useState('2');
  const [costPerDisplayUnit, setCostPerDisplayUnit] = useState('300');

  // Adjust / Wastage Modal
  const [adjustMat, setAdjustMat] = useState<any | null>(null);
  const [adjustType, setAdjustType] = useState<'PURCHASE' | 'WASTAGE' | 'ADJUSTMENT'>('PURCHASE');
  const [adjustQtyDisplay, setAdjustQtyDisplay] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // Recipe Builder State
  const [selectedMenuId, setSelectedMenuId] = useState('');
  const [recipeLines, setRecipeLines] = useState<Array<{ rawMaterialId: string; quantityRequired: string }>>([]);

  const loadData = useCallback(async () => {
    try {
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
        setMenuItems(menuJson.items || []);
        if (menuJson.items?.length > 0 && !selectedMenuId) {
          setSelectedMenuId(menuJson.items[0].id);
        }
      }
    } catch {
      toast.error('Failed to load raw materials & recipes');
    }
  }, [toast, selectedMenuId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedMenuId) return;
    const existing = recipes.filter((r) => r.menuItemId === selectedMenuId && !r.variantName);
    setRecipeLines(
      existing.map((r) => ({
        rawMaterialId: r.rawMaterialId,
        quantityRequired: String(r.quantityRequired),
      }))
    );
  }, [selectedMenuId, recipes]);

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/restaurant/raw-materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: matName,
          baseUnit,
          displayUnit,
          conversionFactor: Number(conversionFactor) || 1000,
          openingStockDisplay: Number(openingStockDisplay) || 0,
          lowStockAlertDisplay: Number(lowStockAlertDisplay) || 1,
          costPerDisplayUnit: Number(costPerDisplayUnit) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to add raw material');
      toast.success('Raw material added');
      setShowMatModal(false);
      setMatName('');
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustMat) return;
    try {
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
      toast.success('Stock updated');
      setAdjustMat(null);
      setAdjustQtyDisplay('');
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSaveRecipe = async () => {
    if (!selectedMenuId) return;
    try {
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
      toast.success(`Recipe saved! Auto-calculated Food Cost: ₹${json.totalRecipeCost}`);
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <RestaurantGuard>
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[#071D35]">Recipes &amp; Raw Material Inventory</h1>
            <p className="text-xs text-slate-500">Ingredient stock, unit conversions (kg/g, L/ml), automatic order deduction &amp; wastage logs</p>
          </div>
          <button
            type="button"
            onClick={() => setShowMatModal(true)}
            className="px-4 py-2 rounded-xl bg-[#173653] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Raw Material</span>
          </button>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex gap-2">
          {[
            { id: 'MATERIALS', label: `Raw Materials (${materials.length})` },
            { id: 'RECIPES', label: 'Dish Recipe Builder' },
            { id: 'MOVEMENTS', label: 'Stock & Wastage Logs' },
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
                    <th className="p-3">Ingredient</th>
                    <th className="p-3">Available Stock</th>
                    <th className="p-3">Base Unit Stock</th>
                    <th className="p-3">Cost / Unit</th>
                    <th className="p-3">Low Alert</th>
                    <th className="p-3 text-right">Actions</th>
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
                              LOW
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-slate-500 font-mono">{m.currentStock} {m.baseUnit}</td>
                        <td className="p-3 text-slate-600 tabular-nums">
                          ₹{(m.costPerBaseUnit * (m.conversionFactor || 1)).toFixed(2)} / {m.displayUnit}
                        </td>
                        <td className="p-3 text-slate-500">{dispAlert} {m.displayUnit}</td>
                        <td className="p-3 text-right">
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
                            Adjust / Wastage
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {materials.length === 0 && (
                    <tr><td colSpan={6} className="p-8 text-center text-slate-400">No raw materials added yet.</td></tr>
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
                <h2 className="text-sm font-bold text-[#071D35]">Configure Dish Recipe &amp; Auto-Deduction</h2>
                <p className="text-xs text-slate-500">Example: 1 Paneer Butter Masala = 100g Paneer. Selling 10 plates auto-deducts 1 kg!</p>
              </div>
              <select
                value={selectedMenuId}
                onChange={(e) => setSelectedMenuId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
              >
                {menuItems.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} (₹{m.sellingPrice})</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              {recipeLines.map((line, idx) => {
                const mat = materials.find((m) => m.id === line.rawMaterialId);
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={line.rawMaterialId}
                      onChange={(e) => {
                        const copy = [...recipeLines];
                        copy[idx].rawMaterialId = e.target.value;
                        setRecipeLines(copy);
                      }}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                    >
                      <option value="">-- Select Raw Material --</option>
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>{m.name} ({m.baseUnit})</option>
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
                      placeholder={`Qty in ${mat?.baseUnit || 'g'}`}
                      className="w-32 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <span className="text-xs font-semibold text-slate-500 w-10">{mat?.baseUnit || 'g'}</span>
                    <button
                      type="button"
                      onClick={() => setRecipeLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setRecipeLines((prev) => [...prev, { rawMaterialId: materials[0]?.id || '', quantityRequired: '100' }])}
                className="text-xs font-semibold text-[#2878CE] hover:underline cursor-pointer"
              >
                + Add Ingredient
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={handleSaveRecipe}
                className="px-5 py-2.5 rounded-xl bg-[#008A36] hover:bg-[#006B2B] text-white text-xs font-semibold cursor-pointer"
              >
                Save Recipe &amp; Update Food Cost
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: STOCK & WASTAGE LOGS */}
        {activeTab === 'MOVEMENTS' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Material</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Delta (Base Unit)</th>
                    <th className="p-3">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.map((mv) => (
                    <tr key={mv.id}>
                      <td className="p-3 text-slate-500">{new Date(mv.createdAt).toLocaleString('en-IN')}</td>
                      <td className="p-3 font-semibold text-slate-900">{mv.rawMaterial?.name}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">{mv.type}</span>
                      </td>
                      <td className={`p-3 font-bold tabular-nums ${mv.quantity >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {mv.quantity >= 0 ? `+${mv.quantity}` : mv.quantity} {mv.rawMaterial?.baseUnit}
                      </td>
                      <td className="p-3 text-slate-600">{mv.reason}</td>
                    </tr>
                  ))}
                  {movements.length === 0 && (
                    <tr><td colSpan={5} className="p-8 text-center text-slate-400">No stock movements recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Add Raw Material Modal */}
        {showMatModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form onSubmit={handleAddMaterial} className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-[#071D35]">Add Raw Material</h3>
                <button type="button" onClick={() => setShowMatModal(false)} className="text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Ingredient Name *</label>
                  <input required value={matName} onChange={(e) => setMatName(e.target.value)} placeholder="e.g. Fresh Paneer / Cooking Oil" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Display Unit</label>
                  <select
                    value={displayUnit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDisplayUnit(val);
                      if (val === 'kg') { setBaseUnit('g'); setConversionFactor('1000'); }
                      else if (val === 'L') { setBaseUnit('ml'); setConversionFactor('1000'); }
                      else { setBaseUnit('pcs'); setConversionFactor('1'); }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <option value="kg">Kilogram (kg → g)</option>
                    <option value="L">Litre (L → ml)</option>
                    <option value="pcs">Pieces (pcs)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Cost per {displayUnit} (₹)</label>
                  <input type="number" value={costPerDisplayUnit} onChange={(e) => setCostPerDisplayUnit(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Opening Stock ({displayUnit})</label>
                  <input type="number" step="0.01" value={openingStockDisplay} onChange={(e) => setOpeningStockDisplay(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Low Alert ({displayUnit})</label>
                  <input type="number" step="0.01" value={lowStockAlertDisplay} onChange={(e) => setLowStockAlertDisplay(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
                </div>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer">Save Raw Material</button>
            </form>
          </div>
        )}

        {/* Adjust / Wastage Modal */}
        {adjustMat && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form onSubmit={handleAdjustStock} className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#071D35]">Update Stock: {adjustMat.name}</h3>
                <button type="button" onClick={() => setAdjustMat(null)} className="text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <select value={adjustType} onChange={(e) => setAdjustType(e.target.value as any)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs">
                <option value="PURCHASE">Add Purchase Stock (+)</option>
                <option value="WASTAGE">Record Wastage / Spoilage (-)</option>
                <option value="ADJUSTMENT">Manual Stock Adjustment (+/-)</option>
              </select>
              <input required type="number" step="0.01" value={adjustQtyDisplay} onChange={(e) => setAdjustQtyDisplay(e.target.value)} placeholder={`Quantity in ${adjustMat.displayUnit}`} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="Reason / Supplier note" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#173653] text-white text-xs font-semibold cursor-pointer">Update Stock</button>
            </form>
          </div>
        )}
      </div>
    </RestaurantGuard>
  );
}
