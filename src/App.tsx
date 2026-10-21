import { useState, useRef, useCallback, useMemo } from 'react';
import {
  Sofa, Bed, Table2, ShoppingBag, Calculator, Grid3x3, RotateCcw,
  Trash2, Plus, Tag, TrendingDown, Sparkles, Move, Maximize2, Wallet,
  Check, ArrowRight, Building2,
} from 'lucide-react';

/* ============================================================
   RoomScale — interactive room planner + catalog budget deck
   ============================================================ */

type FurnitureType = 'sofa' | 'bed' | 'table';
type Catalog = 'IKEA' | 'Livspace';

interface FurnitureItem {
  id: string;
  type: FurnitureType;
  label: string;
  // position in canvas px (top-left)
  x: number;
  y: number;
  // size in canvas px
  w: number;
  h: number;
  rotation: number;
  color: string;
}

interface CatalogItem {
  id: string;
  name: string;
  brand: Catalog;
  price: number;
  // real-world dimensions in meters
  width: number;
  depth: number;
  category: FurnitureType;
  tag: string;
  color: string;
}

const GRID_COLS = 20;
const GRID_ROWS = 14;
const CELL = 30; // px per cell

const CANVAS_W = GRID_COLS * CELL;
const CANVAS_H = GRID_ROWS * CELL;

const FURNITURE_META: Record<FurnitureType, { label: string; color: string; w: number; h: number }> = {
  sofa: { label: 'Sofa', color: '#2563eb', w: 5 * CELL, h: 2 * CELL },
  bed: { label: 'Bed', color: '#0d9488', w: 6 * CELL, h: 4 * CELL },
  table: { label: 'Table', color: '#d97706', w: 4 * CELL, h: 3 * CELL },
};

const CATALOG: CatalogItem[] = [
  { id: 'c1', name: 'Söderhamn 3-Seat', brand: 'IKEA', price: 799, width: 2.18, depth: 0.88, category: 'sofa', tag: 'Popular', color: '#2563eb' },
  { id: 'c2', name: 'Vimle Sectional', brand: 'IKEA', price: 1249, width: 2.66, depth: 0.93, category: 'sofa', tag: 'Premium', color: '#3b82f6' },
  { id: 'c3', name: 'Lisabo Sectional', brand: 'IKEA', price: 549, width: 1.94, depth: 0.86, category: 'sofa', tag: 'Budget', color: '#60a5fa' },
  { id: 'c4', name: 'Aria 3-Seater', brand: 'Livspace', price: 1099, width: 2.10, depth: 0.90, category: 'sofa', tag: 'Trending', color: '#2563eb' },
  { id: 'c5', name: 'Malm 160x200', brand: 'IKEA', price: 399, width: 1.60, depth: 2.00, category: 'bed', tag: 'Budget', color: '#0d9488' },
  { id: 'c6', name: 'Slakt 90x200', brand: 'IKEA', price: 249, width: 0.90, depth: 2.00, category: 'bed', tag: 'Kids', color: '#14b8a6' },
  { id: 'c7', name: 'Nest Bed Queen', brand: 'Livspace', price: 899, width: 1.50, depth: 2.10, category: 'bed', tag: 'Premium', color: '#0d9488' },
  { id: 'c8', name: 'Ingo Dining Table', brand: 'IKEA', price: 179, width: 1.20, depth: 0.75, category: 'table', tag: 'Budget', color: '#d97706' },
  { id: 'c9', name: 'Bjurstra Table', brand: 'IKEA', price: 299, width: 1.50, depth: 0.95, category: 'table', tag: 'Extendable', color: '#f59e0b' },
  { id: 'c10', name: 'Oden Dining Set', brand: 'Livspace', price: 649, width: 1.80, depth: 0.90, category: 'table', tag: 'Premium', color: '#d97706' },
];

const SCALE_M_PER_CELL = 0.15; // each grid cell = 15cm

let idCounter = 0;
const nextId = () => `item-${++idCounter}`;

function snap(v: number) {
  return Math.round(v / CELL) * CELL;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/* ---------- Furniture block on the canvas ---------- */
function FurnitureBlock({
  item, selected, onSelect, onDrag, onResizeStart,
}: {
  item: FurnitureItem;
  selected: boolean;
  onSelect: (id: string) => void;
  onDrag: (id: string, dx: number, dy: number) => void;
  onResizeStart: (id: string, e: React.PointerEvent) => void;
}) {
  const dragRef = useRef<{ startX: number; startY: number; itemX: number; itemY: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    onSelect(item.id);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, itemX: item.x, itemY: item.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    onDrag(item.id, dragRef.current.itemX + dx, dragRef.current.itemY + dy);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ }
  };

  const Icon = item.type === 'sofa' ? Sofa : item.type === 'bed' ? Bed : Table2;
  const wM = (item.w / CELL * SCALE_M_PER_CELL).toFixed(2);
  const hM = (item.h / CELL * SCALE_M_PER_CELL).toFixed(2);

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="absolute cursor-move touch-none select-none group"
      style={{
        left: item.x, top: item.y, width: item.w, height: item.h,
        transform: `rotate(${item.rotation}deg)`,
        background: `${item.color}22`,
        border: `2px solid ${selected ? item.color : `${item.color}aa`}`,
        borderRadius: 8,
        boxShadow: selected ? `0 0 0 3px ${item.color}40, 0 8px 24px rgba(0,0,0,0.18)` : '0 4px 12px rgba(0,0,0,0.12)',
        transition: 'box-shadow 0.15s ease, border-color 0.15s ease',
      }}
    >
      <div className="w-full h-full flex flex-col items-center justify-center gap-1 pointer-events-none">
        <Icon size={20} style={{ color: item.color }} />
        <span className="text-[10px] font-semibold" style={{ color: item.color }}>{item.label}</span>
        <span className="text-[9px] text-slate-500">{wM}×{hM}m</span>
      </div>
      {/* Resize handle */}
      {selected && (
        <div
          onPointerDown={(e) => { e.stopPropagation(); onResizeStart(item.id, e); }}
          className="absolute -bottom-1.5 -right-1.5 w-4 h-4 bg-white rounded-full border-2 cursor-se-resize"
          style={{ borderColor: item.color }}
        >
          <div className="w-full h-full flex items-center justify-center">
            <Maximize2 size={8} style={{ color: item.color }} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Main App ---------- */
export default function App() {
  const [items, setItems] = useState<FurnitureItem[]>([
    { id: nextId(), type: 'sofa', label: 'Sofa', x: snap(60), y: snap(90), w: 5 * CELL, h: 2 * CELL, rotation: 0, color: '#2563eb' },
    { id: nextId(), type: 'bed', label: 'Bed', x: snap(360), y: snap(60), w: 6 * CELL, h: 4 * CELL, rotation: 0, color: '#0d9488' },
    { id: nextId(), type: 'table', label: 'Table', x: snap(120), y: snap(300), w: 4 * CELL, h: 3 * CELL, rotation: 0, color: '#d97706' },
  ]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Catalog | 'All'>('All');
  const [categoryFilter, setCategoryFilter] = useState<FurnitureType | 'All'>('All');
  const [shoppingList, setShoppingList] = useState<{ name: string; brand: Catalog; price: number; qty: number }[] | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const resizeRef = useRef<{ id: string; startX: number; startY: number; startW: number; startH: number } | null>(null);

  /* ----- Drag handlers ----- */
  const handleDrag = useCallback((id: string, nx: number, ny: number) => {
    setItems((prev) => prev.map((it) => {
      if (it.id !== id) return it;
      const snappedX = snap(clamp(nx, 0, CANVAS_W - it.w));
      const snappedY = snap(clamp(ny, 0, CANVAS_H - it.h));
      return { ...it, x: snappedX, y: snappedY };
    }));
  }, []);

  const handleResizeStart = useCallback((id: string, e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const it = items.find((i) => i.id === id);
    if (!it) return;
    resizeRef.current = { id, startX: e.clientX, startY: e.clientY, startW: it.w, startH: it.h };
  }, [items]);

  const handleResizeMove = useCallback((e: React.PointerEvent) => {
    if (!resizeRef.current) return;
    const dx = e.clientX - resizeRef.current.startX;
    const dy = e.clientY - resizeRef.current.startY;
    setItems((prev) => prev.map((it) => {
      if (it.id !== resizeRef.current!.id) return it;
      const w = snap(clamp(resizeRef.current!.startW + dx, CELL * 2, CANVAS_W - it.x));
      const h = snap(clamp(resizeRef.current!.startH + dy, CELL * 2, CANVAS_H - it.y));
      return { ...it, w, h };
    }));
  }, []);

  const handleResizeEnd = useCallback((e: React.PointerEvent) => {
    resizeRef.current = null;
    try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ }
  }, []);

  /* ----- Add furniture ----- */
  const addFurniture = (type: FurnitureType) => {
    const meta = FURNITURE_META[type];
    const placed: FurnitureItem = {
      id: nextId(), type, label: meta.label, x: snap(20), y: snap(20),
      w: meta.w, h: meta.h, rotation: 0, color: meta.color,
    };
    setItems((prev) => [...prev, placed]);
    setSelectedId(placed.id);
  };

  /* ----- Delete / rotate ----- */
  const deleteSelected = () => {
    if (!selectedId) return;
    setItems((prev) => prev.filter((i) => i.id !== selectedId));
    setSelectedId(null);
  };

  const rotateSelected = () => {
    if (!selectedId) return;
    setItems((prev) => prev.map((i) => i.id === selectedId ? { ...i, rotation: (i.rotation + 90) % 360 } : i));
  };

  const resetCanvas = () => {
    setItems([]);
    setSelectedId(null);
    setShoppingList(null);
  };

  /* ----- Generate shopping list & budget ----- */
  const generateShoppingList = () => {
    const typeCounts: Record<FurnitureType, number> = { sofa: 0, bed: 0, table: 0 };
    items.forEach((i) => { typeCounts[i.type]++; });

    const list: { name: string; brand: Catalog; price: number; qty: number }[] = [];
    (Object.keys(typeCounts) as FurnitureType[]).forEach((cat) => {
      const qty = typeCounts[cat];
      if (qty === 0) return;
      // pick cheapest option for each category as optimization
      const options = CATALOG.filter((c) => c.category === cat);
      const cheapest = options.reduce((a, b) => a.price < b.price ? a : b);
      list.push({ name: cheapest.name, brand: cheapest.brand, price: cheapest.price, qty });
    });

    setShoppingList(list);
  };

  /* ----- Derived stats ----- */
  const stats = useMemo(() => {
    const usedCells = items.reduce((s, i) => s + (i.w / CELL) * (i.h / CELL), 0);
    const totalCells = GRID_COLS * GRID_ROWS;
    const usagePct = Math.round((usedCells / totalCells) * 100);
    return { usagePct, count: items.length };
  }, [items]);

  const totalCost = useMemo(() => {
    if (!shoppingList) return 0;
    return shoppingList.reduce((s, i) => s + i.price * i.qty, 0);
  }, [shoppingList]);

  const filteredCatalog = useMemo(() => {
    return CATALOG.filter((c) => filter === 'All' || c.brand === filter)
      .filter((c) => categoryFilter === 'All' || c.category === categoryFilter);
  }, [filter, categoryFilter]);

  const selected = items.find((i) => i.id === selectedId) || null;

  /* ----- Assign a catalog item to selected furniture (for price preview) ----- */
  const assignCatalogToSelected = (cat: CatalogItem) => {
    if (!selectedId) return;
    setItems((prev) => prev.map((i) => i.id === selectedId
      ? { ...i, color: cat.color, label: cat.name.split(' ')[0] }
      : i));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* ===== Top Bar ===== */}
      <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0 z-20">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-teal-500 flex items-center justify-center shadow-sm">
            <Grid3x3 size={18} className="text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight leading-none">RoomScale</h1>
            <p className="text-[11px] text-slate-500 leading-none mt-0.5">Interactive room planner</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-4 text-xs text-slate-500 mr-2">
            <span className="flex items-center gap-1.5"><Move size={13} /> Drag to move</span>
            <span className="flex items-center gap-1.5"><Maximize2 size={13} /> Drag corner to resize</span>
          </div>
          <button
            onClick={resetCanvas}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </header>

      {/* ===== Main Split ===== */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* ---- Left: Canvas ---- */}
        <div className="flex-1 flex flex-col min-w-0 bg-slate-100">
          {/* Toolbar */}
          <div className="h-12 bg-white border-b border-slate-200 flex items-center justify-between px-4 gap-3 shrink-0">
            <div className="flex items-center gap-2">
              {(['sofa', 'bed', 'table'] as FurnitureType[]).map((t) => {
                const Icon = t === 'sofa' ? Sofa : t === 'bed' ? Bed : Table2;
                const meta = FURNITURE_META[t];
                return (
                  <button
                    key={t}
                    onClick={() => addFurniture(t)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                  >
                    <Icon size={14} style={{ color: meta.color }} /> {meta.label}
                  </button>
                );
              })}
              <div className="w-px h-5 bg-slate-200 mx-1" />
              <button
                onClick={deleteSelected}
                disabled={!selectedId}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 size={14} /> Delete
              </button>
              <button
                onClick={rotateSelected}
                disabled={!selectedId}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <RotateCcw size={14} /> Rotate
              </button>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 font-medium">
              <span>{stats.count} items</span>
              <span className="w-px h-4 bg-slate-200" />
              <span>{stats.usagePct}% floor used</span>
            </div>
          </div>

          {/* Canvas */}
          <div className="flex-1 flex items-center justify-center p-6 min-h-0 overflow-auto">
            <div
              ref={canvasRef}
              onPointerDown={() => setSelectedId(null)}
              className="relative shrink-0 rounded-xl bg-white shadow-lg border border-slate-200 overflow-hidden"
              style={{ width: CANVAS_W, height: CANVAS_H }}
            >
              {/* Grid background */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage: `linear-gradient(to right, #eef2f7 1px, transparent 1px), linear-gradient(to bottom, #eef2f7 1px, transparent 1px)`,
                  backgroundSize: `${CELL}px ${CELL}px`,
                }}
              />
              {/* Room outline accent corners */}
              <div className="absolute top-2 left-2 w-6 h-6 border-t-2 border-l-2 border-slate-300 rounded-tl-lg pointer-events-none" />
              <div className="absolute top-2 right-2 w-6 h-6 border-t-2 border-r-2 border-slate-300 rounded-tr-lg pointer-events-none" />
              <div className="absolute bottom-2 left-2 w-6 h-6 border-b-2 border-l-2 border-slate-300 rounded-bl-lg pointer-events-none" />
              <div className="absolute bottom-2 right-2 w-6 h-6 border-b-2 border-r-2 border-slate-300 rounded-br-lg pointer-events-none" />

              {/* Furniture blocks */}
              {items.map((item) => (
                <FurnitureBlock
                  key={item.id}
                  item={item}
                  selected={item.id === selectedId}
                  onSelect={setSelectedId}
                  onDrag={handleDrag}
                  onResizeStart={handleResizeStart}
                />
              ))}

              {/* Resize overlay (when resizing) */}
              <div
                onPointerMove={handleResizeMove}
                onPointerUp={handleResizeEnd}
                className="absolute inset-0"
                style={{ display: resizeRef.current ? 'block' : 'none', touchAction: 'none' }}
              />
            </div>
          </div>

          {/* Selected item inspector */}
          {selected && (
            <div className="h-14 bg-white border-t border-slate-200 flex items-center px-4 gap-4 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full" style={{ background: selected.color }} />
                <span className="text-xs font-semibold text-slate-700">{selected.label}</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {((selected.w / CELL) * SCALE_M_PER_CELL).toFixed(2)}m × {((selected.h / CELL) * SCALE_M_PER_CELL).toFixed(2)}m
              </div>
              <div className="text-[11px] text-slate-500">
                Area {((selected.w / CELL) * (selected.h / CELL) * SCALE_M_PER_CELL * SCALE_M_PER_CELL).toFixed(2)} m²
              </div>
              <div className="text-[11px] text-slate-500">Rotation {selected.rotation}°</div>
              <div className="ml-auto text-[11px] text-slate-400">Tip: drag corner handle to resize</div>
            </div>
          )}
        </div>

        {/* ---- Right: Catalog Deck ---- */}
        <aside className="w-full lg:w-[380px] lg:border-l border-t lg:border-t-0 border-slate-200 bg-white flex flex-col min-h-0 max-h-[60vh] lg:max-h-none">
          {/* Catalog header */}
          <div className="px-5 pt-5 pb-3 shrink-0">
            <div className="flex items-center gap-2 mb-1">
              <ShoppingBag size={16} className="text-blue-600" />
              <h2 className="text-sm font-bold tracking-tight">Catalog Inventory Deck</h2>
            </div>
            <p className="text-[11px] text-slate-500">Live price-tracking from IKEA & Livspace collections</p>

            {/* Brand filter */}
            <div className="flex items-center gap-1.5 mt-3">
              {(['All', 'IKEA', 'Livspace'] as const).map((b) => (
                <button
                  key={b}
                  onClick={() => setFilter(b)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors flex items-center gap-1 ${
                    filter === b
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {b !== 'All' && <Building2 size={11} />}
                  {b}
                </button>
              ))}
            </div>
            {/* Category filter */}
            <div className="flex items-center gap-1.5 mt-1.5">
              {(['All', 'sofa', 'bed', 'table'] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setCategoryFilter(c)}
                  className={`px-2 py-0.5 text-[10px] font-medium rounded-md capitalize transition-colors ${
                    categoryFilter === c
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'text-slate-500 hover:bg-slate-100 border border-transparent'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Catalog scroll list */}
          <div className="flex-1 overflow-y-auto px-4 pb-2 min-h-0">
            <div className="space-y-2">
              {filteredCatalog.map((c) => (
                <div
                  key={c.id}
                  onClick={() => assignCatalogToSelected(c)}
                  className={`group p-3 rounded-xl border cursor-pointer transition-all hover:shadow-md ${
                    selectedId ? 'hover:border-blue-400' : 'cursor-default opacity-90'
                  } border-slate-200 bg-white`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full shrink-0" style={{ background: c.color }} />
                        <p className="text-xs font-semibold text-slate-800 truncate">{c.name}</p>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-slate-400">{c.brand}</span>
                        <span className="text-[10px] text-slate-400">·</span>
                        <span className="text-[10px] text-slate-400">{c.width}×{c.depth}m</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-slate-900">${c.price}</p>
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-medium text-teal-600 bg-teal-50 px-1.5 py-0.5 rounded mt-0.5">
                        <Tag size={8} /> {c.tag}
                      </span>
                    </div>
                  </div>
                  {selectedId && (
                    <div className="mt-2 text-[10px] text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                      <Plus size={10} /> Click to apply style to selected
                    </div>
                  )}
                </div>
              ))}
              {filteredCatalog.length === 0 && (
                <div className="text-center py-8 text-xs text-slate-400">No items match filters</div>
              )}
            </div>
          </div>

          {/* Generate button + budget matrix */}
          <div className="border-t border-slate-200 p-4 shrink-0 bg-slate-50">
            <button
              onClick={generateShoppingList}
              disabled={items.length === 0}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-teal-500 text-white text-sm font-semibold rounded-xl shadow-md hover:shadow-lg hover:from-blue-700 hover:to-teal-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Calculator size={16} />
              Generate Shopping List & Budget
            </button>

            {shoppingList && (
              <div className="mt-4">
                <div className="flex items-center gap-1.5 mb-2">
                  <Sparkles size={13} className="text-blue-600" />
                  <span className="text-xs font-bold text-slate-700">Cost Optimization Matrix</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="bg-slate-100 text-slate-500">
                        <th className="text-left font-medium px-3 py-2">Item</th>
                        <th className="text-left font-medium px-2 py-2">Brand</th>
                        <th className="text-right font-medium px-2 py-2">Qty</th>
                        <th className="text-right font-medium px-3 py-2">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shoppingList.map((s, idx) => (
                        <tr key={idx} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-medium text-slate-700">{s.name}</td>
                          <td className="px-2 py-2 text-slate-500">{s.brand}</td>
                          <td className="px-2 py-2 text-right text-slate-500">{s.qty}</td>
                          <td className="px-3 py-2 text-right font-semibold text-slate-800">${(s.price * s.qty).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white">
                        <td colSpan={3} className="px-3 py-2 font-semibold flex items-center gap-1.5">
                          <Wallet size={12} /> Total Estimated
                        </td>
                        <td className="px-3 py-2 text-right font-bold">${totalCost.toLocaleString()}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[10px] text-teal-600">
                  <TrendingDown size={11} />
                  <span>Optimized: cheapest matching catalog item selected per category</span>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
