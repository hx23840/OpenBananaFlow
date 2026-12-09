import {
  Brush,
  Columns2,
  MousePointer2,
  Redo2,
  ScanSearch,
  SquareDashed,
  Undo2,
} from 'lucide-react';
import type { CanvasMode } from '../types/editor';

interface BottomDockProps {
  mode: CanvasMode;
  onChangeMode: (mode: CanvasMode) => void;
  onDetectObjects: () => void;
  detecting: boolean;
  compareActive: boolean;
  onToggleCompare: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  hasMultipleVersions: boolean;
}

export function BottomDock({
  mode,
  onChangeMode,
  onDetectObjects,
  detecting,
  compareActive,
  onToggleCompare,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  hasMultipleVersions,
}: BottomDockProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-[#1c1c22]/90 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.5)] backdrop-blur-xl">
        <button
          type="button"
          onClick={() => onChangeMode('select')}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
            mode === 'select'
              ? 'bg-white text-zinc-950 ring-2 ring-sky-300/60'
              : 'text-zinc-300 hover:bg-white/10 hover:text-white'
          }`}
          title="Hover & click detected objects"
        >
          <MousePointer2 className="h-3.5 w-3.5" />
          <span>Select</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('box')}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
            mode === 'box'
              ? 'bg-white text-zinc-950 ring-2 ring-sky-300/60'
              : 'text-zinc-300 hover:bg-white/10 hover:text-white'
          }`}
          title="Drag rectangle to select any region"
        >
          <SquareDashed className="h-3.5 w-3.5" />
          <span>Box</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('brush')}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
            mode === 'brush'
              ? 'bg-white text-zinc-950 ring-2 ring-sky-300/60'
              : 'text-zinc-300 hover:bg-white/10 hover:text-white'
          }`}
          title="Paint freehand mask"
        >
          <Brush className="h-3.5 w-3.5" />
          <span>Brush</span>
        </button>

        <div className="mx-1 h-4 w-px bg-white/12" />

        <button
          type="button"
          disabled={detecting}
          onClick={onDetectObjects}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          title="Auto-detect objects with Gemini Vision"
        >
          <ScanSearch className={`h-3.5 w-3.5 text-[#FFE629] ${detecting ? 'animate-spin' : ''}`} />
          <span>{detecting ? 'Scanning…' : 'Detect'}</span>
        </button>

        {hasMultipleVersions && (
          <button
            type="button"
            onClick={onToggleCompare}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
              compareActive
                ? 'bg-[#FFE629] text-zinc-950'
                : 'text-zinc-300 hover:bg-white/10 hover:text-white'
            }`}
            title="Compare against Original"
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Compare</span>
          </button>
        )}

        <div className="mx-1 h-4 w-px bg-white/12" />

        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
          title="Previous version"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
          title="Next version"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
