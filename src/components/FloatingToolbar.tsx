import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Layers,
  Palette,
  Pencil,
  Pipette,
  Plus,
  Sparkles,
  Trash2,
  UserSquare2,
  X,
} from 'lucide-react';
import type { FloatingTool } from '../types/editor';
import { fileToCompressedDataUrl, hexToHsv, hsvToHex } from '../lib/canvas-utils';

interface FloatingToolbarProps {
  anchorXPercent: number;
  anchorYPercent: number;
  targetLabel: string;
  activeTool: FloatingTool;
  busy: boolean;
  previewHex: string;
  onSelectTool: (tool: FloatingTool) => void;
  onPreviewHexChange: (hex: string) => void;
  onSubmitEdit: (prompt: string, referenceImageDataUrl: string | null) => void;
  onSubmitRecolor: (hex: string) => void;
  onRemoveBackground: () => void;
  onExtractLayer: () => void;
  onSplitLayers: () => void;
  onErase: () => void;
  onCloseSelection: () => void;
}

export function FloatingToolbar({
  anchorXPercent,
  anchorYPercent,
  targetLabel,
  activeTool,
  busy,
  previewHex,
  onSelectTool,
  onPreviewHexChange,
  onSubmitEdit,
  onSubmitRecolor,
  onRemoveBackground,
  onExtractLayer,
  onSplitLayers,
  onErase,
  onCloseSelection,
}: FloatingToolbarProps) {
  const [prompt, setPrompt] = useState('');
  const [refImage, setRefImage] = useState<string | null>(null);
  const [hsv, setHsv] = useState(() => hexToHsv(previewHex));
  const [hexInput, setHexInput] = useState(previewHex);
  const svSquareRef = useRef<HTMLDivElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);
  const draggingSvRef = useRef(false);

  useEffect(() => {
    setHexInput(previewHex);
    setHsv((prev) =>
      hsvToHex(prev.h, prev.s, prev.v).toUpperCase() === previewHex.toUpperCase()
        ? prev
        : hexToHsv(previewHex)
    );
  }, [previewHex]);

  // Clamp toolbar horizontally so popovers never clip off canvas edges
  const clampedX = Math.max(18, Math.min(82, anchorXPercent));
  const placePillBelow = anchorYPercent < 14;
  const popoverAbove = !placePillBelow && anchorYPercent > 56;
  const popoverPositionClass = popoverAbove
    ? 'absolute left-1/2 bottom-full mb-2.5 -translate-x-1/2'
    : 'absolute left-1/2 top-full mt-2.5 -translate-x-1/2';

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const el = svSquareRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const nextHsv = { h: hsv.h, s, v };
    setHsv(nextHsv);
    const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setHexInput(nextHex);
    onPreviewHexChange(nextHex);
  };

  const handleEyedropper = async () => {
    const win = window as unknown as {
      EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
    };
    if (!win.EyeDropper) return;
    try {
      const dropper = new win.EyeDropper();
      const result = await dropper.open();
      if (result.sRGBHex) {
        const upper = result.sRGBHex.toUpperCase();
        setHexInput(upper);
        setHsv(hexToHsv(upper));
        onPreviewHexChange(upper);
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const handleAttachRef = async (file: File) => {
    try {
      const { dataUrl } = await fileToCompressedDataUrl(file, 1024);
      setRefImage(dataUrl);
    } catch {
      // Ignore decode failure
    }
  };

  const hueColor = hsvToHex(hsv.h, 1, 1);

  return (
    <div
      className="pointer-events-auto absolute z-30 flex flex-col items-center"
      style={{
        left: `${clampedX}%`,
        top: placePillBelow
          ? `${Math.min(84, anchorYPercent + 4)}%`
          : `${anchorYPercent}%`,
        transform: placePillBelow
          ? 'translate(-50%, 8px) scale(calc(1 / var(--stage-zoom, 1)))'
          : 'translate(-50%, calc(-100% - 10px)) scale(calc(1 / var(--stage-zoom, 1)))',
        transformOrigin: placePillBelow ? 'top center' : 'bottom center',
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* 4-Pill Contextual Toolbar */}
      <div className="flow-pop flex items-center gap-1.5 rounded-full border border-white/15 bg-[#23232a]/90 p-1 shadow-[0_14px_38px_rgba(0,0,0,0.58)] backdrop-blur-2xl">
        <button
          type="button"
          disabled={busy}
          onClick={() => onSelectTool(activeTool === 'edit' ? null : 'edit')}
          className={`flex h-9 w-12 items-center justify-center rounded-full transition ${
            activeTool === 'edit'
              ? 'bg-white text-zinc-950 ring-2 ring-sky-300/70'
              : 'bg-white/6 text-zinc-200 hover:bg-white/15'
          }`}
          title={`Edit ${targetLabel} with prompt`}
        >
          <Pencil className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onSelectTool(activeTool === 'layer' ? null : 'layer')}
          className={`flex h-9 w-12 items-center justify-center rounded-full transition ${
            activeTool === 'layer'
              ? 'bg-white text-zinc-950 ring-2 ring-sky-300/70'
              : 'bg-white/6 text-zinc-200 hover:bg-white/15'
          }`}
          title="Remove background / Extract layer"
        >
          <UserSquare2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onSelectTool(activeTool === 'color' ? null : 'color')}
          className={`flex h-9 w-12 items-center justify-center rounded-full transition ${
            activeTool === 'color'
              ? 'bg-white text-zinc-950 ring-2 ring-sky-300/70'
              : 'bg-white/6 text-zinc-200 hover:bg-white/15'
          }`}
          title="Recolor with HEX picker"
        >
          <Palette className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={onErase}
          className="flex h-9 w-12 items-center justify-center rounded-full bg-white/6 text-zinc-200 transition hover:bg-rose-500/85 hover:text-white"
          title={`Erase ${targetLabel}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Popover 1: Inline Prompt Edit */}
      {activeTool === 'edit' && (
        <div className={`${popoverPositionClass} flow-pop w-[310px] rounded-2xl border border-white/15 bg-[#1a1a21]/95 p-3 shadow-2xl backdrop-blur-2xl`}>
          <div className="flex items-start gap-2">
            <textarea
              rows={2}
              autoFocus
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  onSelectTool(null);
                  return;
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (prompt.trim()) onSubmitEdit(prompt.trim(), refImage);
                }
              }}
              placeholder={`Edit "${targetLabel}" (e.g. change it color to green)...`}
              className="w-full resize-none bg-transparent text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onSelectTool(null)}
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <input
                ref={refInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleAttachRef(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => refInputRef.current?.click()}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/8 text-zinc-300 transition hover:bg-white/15 hover:text-white"
                title="Attach reference image"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              {refImage && (
                <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-white/20">
                  <img src={refImage} alt="Ref" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setRefImage(null)}
                    className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition hover:opacity-100"
                  >
                    <X className="h-3 w-3 text-white" />
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busy || !prompt.trim()}
              onClick={() => onSubmitEdit(prompt.trim(), refImage)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-950 shadow transition hover:bg-zinc-200 disabled:opacity-40"
              title="Run edit"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Popover 2: Remove Background / Extract Layer */}
      {activeTool === 'layer' && (
        <div className={`${popoverPositionClass} flow-pop w-[268px] rounded-2xl border border-white/15 bg-[#23232a]/95 p-2.5 shadow-2xl backdrop-blur-2xl`}>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onRemoveBackground}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/6 px-3 py-2.5 text-xs font-medium text-zinc-100 transition hover:bg-white/14"
            >
              <UserSquare2 className="h-3.5 w-3.5 text-zinc-300" />
              <span>Remove background</span>
              <span className="rounded border border-white/20 bg-black/30 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                NB3
              </span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={onExtractLayer}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/6 px-3 py-2.5 text-xs font-medium text-zinc-100 transition hover:bg-white/14"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#FFE629]" />
              <span>Extract</span>
              <span className="rounded border border-white/20 bg-black/30 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                NB3
              </span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={onSplitLayers}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/6 px-3 py-2.5 text-xs font-medium text-zinc-100 transition hover:bg-white/14"
            >
              <Layers className="h-3.5 w-3.5 text-emerald-400" />
              <span>Split Subject + BG</span>
              <span className="rounded border border-white/20 bg-black/30 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                NB3
              </span>
            </button>

            <button
              type="button"
              onClick={onCloseSelection}
              className="w-full rounded-xl bg-white/14 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/22"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Popover 3: HSV + HEX Color Picker */}
      {activeTool === 'color' && (
        <div className={`${popoverPositionClass} flow-pop w-[280px] rounded-2xl border border-white/15 bg-[#23232a]/95 p-3 shadow-2xl backdrop-blur-2xl`}>
          {/* 2D Saturation / Value square */}
          <div
            ref={svSquareRef}
            className="relative h-36 w-full cursor-crosshair overflow-hidden rounded-xl border border-white/10"
            style={{
              backgroundColor: hueColor,
              backgroundImage:
                'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
            }}
            onPointerDown={(e) => {
              draggingSvRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateSvFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingSvRef.current) return;
              updateSvFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingSvRef.current = false;
            }}
            onPointerCancel={() => {
              draggingSvRef.current = false;
            }}
          >
            <div
              className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.45)]"
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                backgroundColor: previewHex,
              }}
            />
          </div>

          {/* Hue Slider */}
          <div className="mt-3">
            <input
              type="range"
              min={0}
              max={359}
              value={hsv.h}
              onChange={(e) => {
                const h = Number(e.target.value);
                const next = { ...hsv, h };
                setHsv(next);
                const nextHex = hsvToHex(next.h, next.s, next.v);
                setHexInput(nextHex);
                onPreviewHexChange(nextHex);
              }}
              className="flow-hue-slider h-2.5 w-full cursor-pointer rounded-full"
              style={{
                background:
                  'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
              }}
            />
          </div>

          {/* HEX Input + Eyedropper + Done */}
          <div className="mt-3 flex items-center gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-white/15 bg-black/25 px-2.5 py-1.5">
              <span
                className="h-4 w-4 shrink-0 rounded-md border border-white/25"
                style={{ backgroundColor: previewHex }}
              />
              <input
                type="text"
                value={hexInput}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setHexInput(val);
                  if (/^#[0-9A-F]{6}$/.test(val)) {
                    setHsv(hexToHsv(val));
                    onPreviewHexChange(val);
                  }
                }}
                className="w-full bg-transparent font-mono text-xs text-zinc-100 focus:outline-none"
                maxLength={7}
              />
            </div>

            {'EyeDropper' in window && (
              <button
                type="button"
                onClick={() => void handleEyedropper()}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-zinc-200 hover:bg-white/15"
                title="Pick color from screen"
              >
                <Pipette className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => onSubmitRecolor(previewHex)}
              className="shrink-0 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-40"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
