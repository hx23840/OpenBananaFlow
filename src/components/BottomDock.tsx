import {
  Brush,
  Columns2,
  Layers,
  MousePointer2,
  Redo2,
  ScanSearch,
  SquareDashed,
  Undo2,
  Wand2,
} from 'lucide-react';
import type { CanvasMode } from '../types/editor';

interface BottomDockProps {
  mode: CanvasMode;
  onChangeMode: (mode: CanvasMode) => void;
  onDetectObjects: () => void;
  onDecomposeLayers: () => void;
  detecting: boolean;
  busy: boolean;
  objectCount: number;
  compareActive: boolean;
  onToggleCompare: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  hasMultipleVersions: boolean;
}

const TOOL_MODES: Array<{
  id: 'select' | 'wand' | 'box' | 'brush';
  label: string;
  title: string;
  Icon: typeof MousePointer2;
}> = [
  {
    id: 'select',
    label: 'Select',
    title: 'Select objects (V · Right-click for overlapping layers)',
    Icon: MousePointer2,
  },
  {
    id: 'wand',
    label: 'Wand',
    title: 'Magic Point (W) — click any detail pixel to isolate',
    Icon: Wand2,
  },
  {
    id: 'box',
    label: 'Box',
    title: 'Drag box to select region (M)',
    Icon: SquareDashed,
  },
  {
    id: 'brush',
    label: 'Brush',
    title: 'Paint freehand mask (B)',
    Icon: Brush,
  },
];

export function BottomDock({
  mode,
  onChangeMode,
  onDetectObjects,
  onDecomposeLayers,
  detecting,
  busy,
  objectCount,
  compareActive,
  onToggleCompare,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  hasMultipleVersions,
}: BottomDockProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#16161b]/82 p-1.5 ring-1 ring-white/[0.09] shadow-[0_20px_50px_rgba(0,0,0,0.58)] backdrop-blur-2xl">
        {/* Compact Flow-style Tool Icons (active tool expands with label) */}
        {TOOL_MODES.map(({ id, label, title, Icon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeMode(id)}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-all duration-150 active:scale-95 ${
                active
                  ? 'bg-white px-3 text-zinc-950 shadow-sm'
                  : 'w-8 text-zinc-300 hover:bg-white/10 hover:text-white'
              }`}
              title={title}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {active && <span>{label}</span>}
            </button>
          );
        })}

        <div className="mx-1 h-4 w-px bg-white/12" />

        {/* 2 Primary AI Actions */}
        <button
          type="button"
          disabled={detecting || busy}
          onClick={onDetectObjects}
          className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 hover:text-white disabled:opacity-45"
          title="Scan all e-commerce details (3-pass Gemini Vision)"
        >
          <ScanSearch
            className={`h-3.5 w-3.5 text-[#FFE629] ${detecting ? 'animate-spin' : ''}`}
          />
          <span>{detecting ? 'Scanning…' : 'Detect'}</span>
          {!detecting && objectCount > 0 && (
            <span className="rounded-full bg-white/12 px-1.5 py-0.2 text-[10px] font-semibold text-zinc-200">
              {objectCount}
            </span>
          )}
        </button>

        <button
          type="button"
          disabled={busy || detecting}
          onClick={onDecomposeLayers}
          className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 hover:text-white disabled:opacity-45"
          title="Decompose full image into aligned RGBA layers (NB3)"
        >
          <Layers className="h-3.5 w-3.5 text-[#FFE629]" />
          <span>Split</span>
        </button>

        <div className="mx-1 h-4 w-px bg-white/12" />

        {/* Compact Icon Utilities */}
        {hasMultipleVersions && (
          <button
            type="button"
            onClick={onToggleCompare}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
              compareActive
                ? 'bg-[#FFE629] text-zinc-950'
                : 'text-zinc-300 hover:bg-white/10 hover:text-white'
            }`}
            title="Compare against Original"
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
          title="Previous version"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
          title="Next version"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
