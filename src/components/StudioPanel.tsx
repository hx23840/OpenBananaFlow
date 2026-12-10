import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Layers,
  Move,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DetectedCategory,
  DetectedObject,
  ExtractedLayer,
  HistoryVersion,
  LayerBlendMode,
} from '../types/editor';
import { downloadDataUrl } from '../lib/psd-export';

export type StudioTab = 'elements' | 'layers' | 'history';

interface StudioPanelProps {
  open: boolean;
  activeTab: StudioTab;
  onChangeTab: (tab: StudioTab) => void;
  versions: HistoryVersion[];
  activeVersion: HistoryVersion | null;
  activeVersionId: string;
  activeLayers: ExtractedLayer[];
  selectedLayerId: string | null;
  activeObjectId: string | null;
  baseVisible: boolean;
  busy: boolean;
  exportingPsd: boolean;
  onSelectVersion: (id: string) => void;
  onSelectObject: (id: string | null) => void;
  onHoverObject: (id: string | null) => void;
  onExtractSingleObject: (obj: DetectedObject) => void;
  onBatchExtractObjects: (objs: DetectedObject[], alsoCleanBase: boolean) => void;
  onSelectLayer: (layerId: string | null) => void;
  onToggleLayerVisibility: (layerId: string) => void;
  onToggleBaseVisibility: () => void;
  onRenameLayer: (layerId: string, label: string) => void;
  onUpdateLayer: (
    layerId: string,
    patch: Partial<Pick<ExtractedLayer, 'opacity' | 'blendMode' | 'offsetX' | 'offsetY' | 'scale'>>
  ) => void;
  onMoveLayerOrder: (layerId: string, direction: 'up' | 'down') => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onAutoNameLayers: () => void;
  onEnterMoveMode: (layerId: string) => void;
  onExportPsd: () => void;
}

const CATEGORY_LABELS: Record<DetectedCategory | 'all', string> = {
  all: 'All',
  garment: 'Garment',
  accessory: 'Accessory',
  prop: 'Prop',
  text: 'Text',
  background: 'BG',
  person: 'Person',
};

const BLEND_MODES: Array<{ value: LayerBlendMode; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'soft light', label: 'Soft Light' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
];

export function StudioPanel({
  open,
  activeTab,
  onChangeTab,
  versions,
  activeVersion,
  activeVersionId,
  activeLayers,
  selectedLayerId,
  activeObjectId,
  baseVisible,
  busy,
  exportingPsd,
  onSelectVersion,
  onSelectObject,
  onHoverObject,
  onExtractSingleObject,
  onBatchExtractObjects,
  onSelectLayer,
  onToggleLayerVisibility,
  onToggleBaseVisibility,
  onRenameLayer,
  onUpdateLayer,
  onMoveLayerOrder,
  onDuplicateLayer,
  onDeleteLayer,
  onAutoNameLayers,
  onEnterMoveMode,
  onExportPsd,
}: StudioPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<DetectedCategory | 'all'>('all');
  const [elementQuery, setElementQuery] = useState('');
  const [layerQuery, setLayerQuery] = useState('');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [alsoCleanBase, setAlsoCleanBase] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [inspectLayer, setInspectLayer] = useState<ExtractedLayer | null>(null);

  const objects = activeVersion?.objects ?? [];

  const filteredObjects = useMemo(() => {
    let list = [...objects].reverse();
    if (categoryFilter !== 'all') {
      list = list.filter((o) => (o.category ?? 'prop') === categoryFilter);
    }
    const q = elementQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((o) => o.label.toLowerCase().includes(q));
    }
    return list;
  }, [objects, categoryFilter, elementQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: objects.length };
    for (const o of objects) {
      const cat = o.category ?? 'prop';
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
    return counts;
  }, [objects]);

  const checkedObjects = useMemo(
    () => objects.filter((o) => checkedIds.has(o.id)),
    [objects, checkedIds]
  );

  const layersTopDown = useMemo(() => {
    const rev = [...activeLayers].reverse();
    const q = layerQuery.trim().toLowerCase();
    if (!q) return rev;
    return rev.filter((l) => l.label.toLowerCase().includes(q));
  }, [activeLayers, layerQuery]);

  const selectedLayer = useMemo(
    () => activeLayers.find((l) => l.id === selectedLayerId) ?? null,
    [activeLayers, selectedLayerId]
  );

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleAllFiltered = () => {
    const allChecked =
      filteredObjects.length > 0 &&
      filteredObjects.every((o) => checkedIds.has(o.id));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (allChecked) {
        filteredObjects.forEach((o) => next.delete(o.id));
      } else {
        filteredObjects.forEach((o) => next.add(o.id));
      }
      return next;
    });
  };

  const commitRename = () => {
    if (renamingId && renameDraft.trim()) {
      onRenameLayer(renamingId, renameDraft.trim());
    }
    setRenamingId(null);
  };

  if (!open) return null;

  return (
    <>
      <aside className="relative z-20 my-3 mr-5 flex w-[288px] shrink-0 flex-col overflow-hidden rounded-2xl bg-[#15151b]/78 ring-1 ring-white/[0.08] shadow-[0_24px_64px_rgba(0,0,0,0.58)] backdrop-blur-2xl">
        {/* Clean 3-Tab Segmented Switcher (Text-only, zero clipping) */}
        <div className="shrink-0 px-3.5 pt-3.5 pb-2.5">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.04] p-1">
            {(
              [
                { id: 'elements', label: 'Elements', count: objects.length },
                { id: 'layers', label: 'Layers', count: activeLayers.length },
                { id: 'history', label: 'History', count: versions.length },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-lg py-1.5 text-[11.5px] font-medium transition ${
                    isActive
                      ? 'bg-white text-zinc-950 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`tabular-nums text-[10px] ${
                      isActive ? 'text-zinc-500' : 'text-zinc-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: ELEMENTS */}
        {activeTab === 'elements' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Search Input */}
            <div className="shrink-0 px-3.5 pb-2.5">
              <div className="flex items-center gap-2 rounded-xl bg-white/[0.05] px-2.5 py-1.5 transition focus-within:bg-white/[0.08] focus-within:ring-1 focus-within:ring-white/15">
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <input
                  type="text"
                  value={elementQuery}
                  onChange={(e) => setElementQuery(e.target.value)}
                  placeholder="Search elements…"
                  className="w-full bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                />
                {elementQuery && (
                  <button
                    type="button"
                    onClick={() => setElementQuery('')}
                    className="text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Clean Monochrome Category Filter Chips */}
            <div className="flex shrink-0 flex-wrap gap-1 px-3.5 pb-2.5">
              {(['all', 'garment', 'accessory', 'prop', 'text', 'background'] as const).map(
                (cat) => {
                  const count = categoryCounts[cat] ?? 0;
                  if (cat !== 'all' && count === 0) return null;
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? 'bg-white text-zinc-950'
                          : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                      }`}
                    >
                      <span>{CATEGORY_LABELS[cat]}</span>
                      <span className="tabular-nums text-[10px] opacity-60">{count}</span>
                    </button>
                  );
                }
              )}
            </div>

            {/* Subtle Action Subheader */}
            <div className="flex shrink-0 items-center justify-between border-t border-white/[0.06] px-3.5 py-2 text-[11px] text-zinc-500">
              <span>Click to edit · Check to split</span>
              {filteredObjects.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllFiltered}
                  className="font-medium text-zinc-300 transition hover:text-white"
                >
                  {filteredObjects.every((o) => checkedIds.has(o.id))
                    ? 'Clear'
                    : 'Select All'}
                </button>
              )}
            </div>

            {/* Borderless Calm Element List */}
            <div className="flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-3">
              {filteredObjects.length === 0 ? (
                <div className="mx-1 mt-2 rounded-xl bg-white/[0.03] p-4 text-center text-xs text-zinc-500">
                  No elements found. Click <strong className="text-zinc-300">Detect</strong> or use{' '}
                  <strong className="text-zinc-300">Wand</strong>.
                </div>
              ) : (
                filteredObjects.map((obj) => {
                  const isSelected = obj.id === activeObjectId;
                  const isChecked = checkedIds.has(obj.id);
                  const cat = obj.category ?? 'prop';
                  return (
                    <div
                      key={obj.id}
                      onMouseEnter={() => onHoverObject(obj.id)}
                      onMouseLeave={() => onHoverObject(null)}
                      className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 transition ${
                        isSelected
                          ? 'bg-white/[0.11] text-white'
                          : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleCheck(obj.id)}
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border transition ${
                          isChecked
                            ? 'border-white bg-white text-zinc-950'
                            : 'border-white/20 bg-transparent text-transparent hover:border-white/45'
                        }`}
                        title="Select for batch layer extraction"
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectObject(obj.id)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                      >
                        <span className="truncate text-xs font-normal">{obj.label}</span>
                        <span className="shrink-0 text-[10px] capitalize text-zinc-500 group-hover:hidden">
                          {CATEGORY_LABELS[cat]}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onExtractSingleObject(obj)}
                        className="hidden shrink-0 items-center gap-1 rounded-lg bg-white/[0.09] px-2 py-0.5 text-[10px] font-medium text-zinc-200 transition hover:bg-white hover:text-zinc-950 group-hover:flex disabled:opacity-35"
                        title={`Extract "${obj.label}" to transparent RGBA layer`}
                      >
                        <Scissors className="h-2.5 w-2.5" />
                        <span>Layer</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Batch Extract Footer */}
            {checkedObjects.length > 0 && (
              <div className="shrink-0 space-y-2.5 border-t border-white/[0.07] bg-white/[0.03] p-3.5">
                <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
                  <span>Inpaint clean background</span>
                  <input
                    type="checkbox"
                    checked={alsoCleanBase}
                    onChange={(e) => setAlsoCleanBase(e.target.checked)}
                    className="h-3.5 w-3.5 accent-white"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onBatchExtractObjects(checkedObjects, alsoCleanBase);
                    setCheckedIds(new Set());
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-xs font-semibold text-zinc-950 shadow-sm transition hover:bg-zinc-200 active:scale-[0.98] disabled:opacity-40"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>
                    Split {checkedObjects.length} → RGBA Layer
                    {checkedObjects.length === 1 ? '' : 's'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: LAYERS */}
        {activeTab === 'layers' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Search Layers + Auto-Name */}
            <div className="flex shrink-0 items-center gap-1.5 px-3.5 pb-2.5">
              <div className="flex flex-1 items-center gap-2 rounded-xl bg-white/[0.05] px-2.5 py-1.5 transition focus-within:bg-white/[0.08] focus-within:ring-1 focus-within:ring-white/15">
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <input
                  type="text"
                  value={layerQuery}
                  onChange={(e) => setLayerQuery(e.target.value)}
                  placeholder="Search layers…"
                  className="w-full bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                />
                {layerQuery && (
                  <button
                    type="button"
                    onClick={() => setLayerQuery('')}
                    className="text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={busy || activeLayers.length === 0}
                onClick={onAutoNameLayers}
                className="flex h-8 shrink-0 items-center gap-1 rounded-xl bg-white/[0.06] px-2.5 text-[11px] font-medium text-zinc-200 transition hover:bg-white/[0.12] hover:text-white active:scale-95 disabled:opacity-35"
                title="Auto-name layers after the actual object inside each layer"
              >
                <Sparkles className="h-3 w-3 text-[#F2D45C]" />
                <span>Name</span>
              </button>
            </div>

            {/* Selected Layer Controls */}
            {selectedLayer && (
              <div className="mx-3.5 mb-2.5 shrink-0 space-y-2 rounded-xl bg-white/[0.04] p-2.5">
                <div className="flex items-center gap-2">
                  <select
                    value={selectedLayer.blendMode ?? 'normal'}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        blendMode: e.target.value as LayerBlendMode,
                      })
                    }
                    className="w-[104px] rounded-lg bg-white/[0.07] px-2 py-1 text-[11px] text-zinc-100 focus:outline-none"
                    title="Blend Mode"
                  >
                    {BLEND_MODES.map((m) => (
                      <option key={m.value} value={m.value} className="bg-[#18181f]">
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((selectedLayer.opacity ?? 1) * 100)}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          opacity: Number(e.target.value) / 100,
                        })
                      }
                      className="flow-slider w-full cursor-pointer"
                    />
                    <span className="w-8 text-right font-mono text-[10px] tabular-nums text-zinc-300">
                      {Math.round((selectedLayer.opacity ?? 1) * 100)}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1.5 text-[10px] text-zinc-400">
                  <span className="font-mono tabular-nums">
                    X:{Math.round(selectedLayer.offsetX ?? 0)}% Y:
                    {Math.round(selectedLayer.offsetY ?? 0)}% ·{' '}
                    {Math.round((selectedLayer.scale ?? 1) * 100)}%
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEnterMoveMode(selectedLayer.id)}
                      className="flex items-center gap-1 rounded-lg bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-zinc-100 transition hover:bg-white hover:text-zinc-950 active:scale-95"
                      title="Drag & scroll-scale this layer on canvas"
                    >
                      <Move className="h-2.5 w-2.5" />
                      <span>Move</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, {
                          offsetX: 0,
                          offsetY: 0,
                          scale: 1,
                        })
                      }
                      className="rounded-lg bg-white/[0.06] p-1 text-zinc-400 hover:bg-white/[0.12] hover:text-white"
                      title="Reset transform"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Borderless Calm Z-Order Stack */}
            <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-2">
              {layersTopDown.length === 0 ? (
                <div className="mx-1 mt-1 rounded-xl bg-white/[0.03] p-4 text-center text-xs text-zinc-500">
                  No RGBA layers yet. Hover any item in{' '}
                  <strong className="text-zinc-300">Elements</strong> and click{' '}
                  <strong className="text-zinc-300">Layer</strong>, or click{' '}
                  <strong className="text-zinc-300">Split</strong>.
                </div>
              ) : (
                layersTopDown.map((layer, topIdx) => {
                  const isSelected = layer.id === selectedLayerId;
                  const isRenaming = renamingId === layer.id;
                  return (
                    <div
                      key={layer.id}
                      onClick={() => onSelectLayer(layer.id)}
                      className={`group flex flex-col gap-1.5 rounded-xl px-2 py-1.5 transition ${
                        isSelected
                          ? 'bg-white/[0.11] ring-1 ring-white/15'
                          : layer.visible
                            ? 'hover:bg-white/[0.06]'
                            : 'opacity-45 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLayerVisibility(layer.id);
                          }}
                          className="shrink-0 rounded-md p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                          title={layer.visible ? `Hide ${layer.label}` : `Show ${layer.label}`}
                        >
                          {layer.visible ? (
                            <Eye className="h-3.5 w-3.5 text-zinc-200" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-zinc-500" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectLayer(layer);
                          }}
                          className="checkerboard h-8 w-8 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10"
                          title="Inspect RGBA cutout"
                        >
                          <img
                            src={layer.dataUrl}
                            alt={layer.label}
                            className="h-full w-full object-contain p-0.5"
                          />
                        </button>

                        <div className="min-w-0 flex-1">
                          {isRenaming ? (
                            <input
                              type="text"
                              autoFocus
                              value={renameDraft}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onBlur={commitRename}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename();
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              className="w-full rounded-md bg-black/50 px-1.5 py-0.5 text-xs text-white outline-none ring-1 ring-white/30"
                            />
                          ) : (
                            <div
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setRenamingId(layer.id);
                                setRenameDraft(layer.label);
                              }}
                              className="truncate text-xs font-medium text-zinc-100"
                              title="Double-click to rename layer"
                            >
                              {layer.label}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                            <span>RGBA</span>
                            {(layer.opacity ?? 1) < 1 && (
                              <span className="tabular-nums">
                                · {Math.round((layer.opacity ?? 1) * 100)}%
                              </span>
                            )}
                            {layer.blendMode && layer.blendMode !== 'normal' && (
                              <span className="capitalize">· {layer.blendMode}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`items-center justify-end gap-0.5 pt-0.5 ${
                          isSelected ? 'flex' : 'hidden group-hover:flex'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={topIdx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveLayerOrder(layer.id, 'up');
                          }}
                          className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-25"
                          title="Move layer up (closer to front)"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={topIdx === layersTopDown.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveLayerOrder(layer.id, 'down');
                          }}
                          className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-25"
                          title="Move layer down (closer to back)"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateLayer(layer.id);
                          }}
                          className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                          title="Duplicate layer"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadDataUrl(
                              layer.dataUrl,
                              `${layer.label.toLowerCase().replace(/\s+/g, '-')}.png`
                            );
                          }}
                          className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                          title="Download transparent PNG"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteLayer(layer.id);
                          }}
                          className="rounded-md p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                          title="Delete layer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Pinned Bottom Row: Base Background */}
              {activeVersion && (
                <div className="mt-1 border-t border-white/[0.06] pt-1.5">
                  <div
                    className={`flex items-center gap-2 rounded-xl px-2 py-1.5 transition ${
                      baseVisible ? 'hover:bg-white/[0.05]' : 'opacity-45 hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={onToggleBaseVisibility}
                      className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                      title={baseVisible ? 'Hide Background (Base)' : 'Show Background (Base)'}
                    >
                      {baseVisible ? (
                        <Eye className="h-3.5 w-3.5 text-zinc-200" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-zinc-500" />
                      )}
                    </button>
                    <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-zinc-900 ring-1 ring-white/10">
                      <img
                        src={activeVersion.dataUrl}
                        alt="Base Background"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-zinc-200">
                        Background
                      </div>
                      <div className="truncate text-[10px] text-zinc-500">
                        {activeVersion.actionLabel}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky PSD Export Button */}
            <div className="shrink-0 px-3.5 pb-3.5 pt-2">
              <button
                type="button"
                disabled={!activeVersion || exportingPsd}
                onClick={onExportPsd}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-xs font-semibold text-zinc-950 shadow-sm transition hover:bg-zinc-200 active:scale-[0.98] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {exportingPsd ? 'Exporting PSD…' : 'Export Photoshop (.PSD)'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: HISTORY */}
        {activeTab === 'history' && (
          <div className="flex-1 space-y-2.5 overflow-y-auto px-3.5 pb-3.5">
            {versions.map((ver, idx) => {
              const isActive = ver.id === activeVersionId;
              return (
                <button
                  key={ver.id}
                  type="button"
                  onClick={() => onSelectVersion(ver.id)}
                  className={`group relative w-full overflow-hidden rounded-xl text-left transition ${
                    isActive
                      ? 'ring-2 ring-white/80'
                      : 'opacity-75 ring-1 ring-white/10 hover:opacity-100 hover:ring-white/30'
                  }`}
                >
                  <img
                    src={ver.dataUrl}
                    alt={ver.actionLabel}
                    className="aspect-[16/9] w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2.5 py-1.5">
                    <div className="truncate text-[11px] font-medium text-white">
                      {idx === 0 ? 'Original' : ver.actionLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Extracted Layer Inspector Modal */}
      {inspectLayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setInspectLayer(null)}
        >
          <div
            className="flow-pop w-full max-w-md rounded-2xl bg-[#18181f] p-4 ring-1 ring-white/12 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#F2D45C]" />
                <h3 className="text-sm font-semibold text-white">
                  {inspectLayer.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectLayer(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="checkerboard mt-3 flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl p-2 ring-1 ring-white/10">
              <img
                src={inspectLayer.dataUrl}
                alt={inspectLayer.label}
                className="max-h-full max-w-full object-contain"
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteLayer(inspectLayer.id);
                  setInspectLayer(null);
                }}
                className="flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadDataUrl(
                    inspectLayer.dataUrl,
                    `layer-${inspectLayer.label.toLowerCase().replace(/\s+/g, '-')}.png`
                  )
                }
                className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
