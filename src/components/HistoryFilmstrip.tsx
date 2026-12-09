import { useState } from 'react';
import { Download, Eye, EyeOff, Layers, Trash2, X } from 'lucide-react';
import type { ExtractedLayer, HistoryVersion } from '../types/editor';
import { downloadDataUrl } from '../lib/psd-export';

interface HistoryFilmstripProps {
  versions: HistoryVersion[];
  layers: ExtractedLayer[];
  activeVersionId: string;
  onSelectVersion: (id: string) => void;
  onToggleLayerVisibility: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
}

export function HistoryFilmstrip({
  versions,
  layers,
  activeVersionId,
  onSelectVersion,
  onToggleLayerVisibility,
  onDeleteLayer,
}: HistoryFilmstripProps) {
  const [inspectLayer, setInspectLayer] = useState<ExtractedLayer | null>(null);

  return (
    <>
      <aside className="relative z-20 flex w-[132px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-white/10 bg-black/25 px-3 py-4 backdrop-blur-md">
        <div className="flex items-center justify-between px-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          <span>History</span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-zinc-300">
            {versions.length}
          </span>
        </div>

        <div className="flex flex-col gap-3.5">
          {versions.map((ver, idx) => {
            const isActive = ver.id === activeVersionId;
            const childLayers = layers.filter((l) => l.parentVersionId === ver.id);
            return (
              <div key={ver.id} className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectVersion(ver.id)}
                  className={`group relative overflow-hidden rounded-xl border transition ${
                    isActive
                      ? 'border-white ring-2 ring-white/40'
                      : 'border-white/15 opacity-75 hover:border-white/40 hover:opacity-100'
                  }`}
                  title={ver.actionLabel}
                >
                  <img
                    src={ver.dataUrl}
                    alt={ver.actionLabel}
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-1.5 py-1 text-left">
                    <div className="truncate text-[9px] font-medium text-white">
                      {idx === 0 ? 'Original' : ver.actionLabel}
                    </div>
                  </div>
                </button>

                {/* Nested extracted transparent layers under their parent version */}
                {childLayers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-0.5">
                    {childLayers.map((layer) => (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => setInspectLayer(layer)}
                        className={`checkerboard group relative h-8 w-8 overflow-hidden rounded-lg border transition ${
                          layer.visible
                            ? 'border-[#FFE629]/80'
                            : 'border-white/15 opacity-50'
                        }`}
                        title={`Extracted layer: ${layer.label} (click to inspect)`}
                      >
                        <img
                          src={layer.dataUrl}
                          alt={layer.label}
                          className="h-full w-full object-contain p-0.5"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Extracted Layer Inspector Modal */}
      {inspectLayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setInspectLayer(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#1a1a20] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#FFE629]" />
                <h3 className="text-sm font-semibold text-white">
                  Extracted Layer · {inspectLayer.label}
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

            <div className="checkerboard mt-3 flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl border border-white/10 p-2">
              <img
                src={inspectLayer.dataUrl}
                alt={inspectLayer.label}
                className="max-h-full max-w-full object-contain"
              />
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onToggleLayerVisibility(inspectLayer.id);
                  setInspectLayer((prev) =>
                    prev ? { ...prev, visible: !prev.visible } : null
                  );
                }}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/15"
              >
                {inspectLayer.visible ? (
                  <>
                    <Eye className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Included in PSD</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Hidden in PSD</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteLayer(inspectLayer.id);
                    setInspectLayer(null);
                  }}
                  className="flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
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
                  className="flex items-center gap-1.5 rounded-xl bg-[#FFE629] px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-[#ffec5c]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PNG</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
