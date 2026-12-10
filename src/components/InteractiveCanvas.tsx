import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Minus, Plus, Upload } from 'lucide-react';
import type {
  CanvasMode,
  DetectedObject,
  ExtractedLayer,
  FloatingTool,
  HistoryVersion,
  LayerBlendMode,
  NormalizedBox,
} from '../types/editor';
import { FloatingToolbar } from './FloatingToolbar';

function toCssBlendMode(mode?: LayerBlendMode): React.CSSProperties['mixBlendMode'] {
  if (!mode || mode === 'normal') return 'normal';
  if (mode === 'soft light') return 'soft-light';
  return mode;
}

interface InteractiveCanvasProps {
  version: HistoryVersion;
  originalVersion: HistoryVersion;
  activeLayers: ExtractedLayer[];
  baseVisible: boolean;
  selectedLayerId: string | null;
  externalHoveredObjectId: string | null;
  mode: CanvasMode;
  activeObjectId: string | null;
  customBox: NormalizedBox | null;
  brushMaskDataUrl: string | null;
  activeTool: FloatingTool;
  previewHex: string;
  busy: boolean;
  busyLabel: string;
  compareActive: boolean;
  onSelectObject: (id: string | null) => void;
  onSetCustomBox: (box: NormalizedBox | null) => void;
  onSetBrushMask: (dataUrl: string | null) => void;
  onPointDetect: (nx: number, ny: number) => void;
  onUpdateLayerTransform: (
    layerId: string,
    patch: { offsetX?: number; offsetY?: number; scale?: number }
  ) => void;
  onExitMoveMode: () => void;
  onSelectTool: (tool: FloatingTool) => void;
  onPreviewHexChange: (hex: string) => void;
  onSubmitEdit: (prompt: string, refImage: string | null) => void;
  onSubmitRecolor: (hex: string) => void;
  onRemoveBackground: () => void;
  onExtractLayer: () => void;
  onSplitLayers: () => void;
  onErase: () => void;
  onUploadFile: (file: File) => void;
}

export function InteractiveCanvas({
  version,
  originalVersion,
  activeLayers,
  baseVisible,
  selectedLayerId,
  externalHoveredObjectId,
  mode,
  activeObjectId,
  customBox,
  brushMaskDataUrl,
  activeTool,
  previewHex,
  busy,
  busyLabel,
  compareActive,
  onSelectObject,
  onSetCustomBox,
  onSetBrushMask,
  onPointDetect,
  onUpdateLayerTransform,
  onExitMoveMode,
  onSelectTool,
  onPreviewHexChange,
  onSubmitEdit,
  onSubmitRecolor,
  onRemoveBackground,
  onExtractLayer,
  onSplitLayers,
  onErase,
  onUploadFile,
}: InteractiveCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const brushCanvasRef = useRef<HTMLCanvasElement>(null);
  const [hoveredObjectId, setHoveredObjectId] = useState<string | null>(null);
  const [dragBoxStart, setDragBoxStart] = useState<{ x: number; y: number } | null>(null);
  const [draftBox, setDraftBox] = useState<NormalizedBox | null>(null);
  const [isPainting, setIsPainting] = useState(false);
  const [moveDragStart, setMoveDragStart] = useState<{
    clientX: number;
    clientY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panDragStart, setPanDragStart] = useState<{
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    xPercent: number;
    yPercent: number;
    hits: DetectedObject[];
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      setSpaceHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const resetViewport = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const stepZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(0.5, Math.min(3, Math.round((prev + delta) * 100) / 100));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  // Always enforce LARGEST-AREA-FIRST in DOM so smaller detail boxes sit on top for hover & click
  const orderedObjects = useMemo(
    () =>
      [...version.objects].sort((a, b) => {
        const areaA = Math.max(0, a.box[2] - a.box[0]) * Math.max(0, a.box[3] - a.box[1]);
        const areaB = Math.max(0, b.box[2] - b.box[0]) * Math.max(0, b.box[3] - b.box[1]);
        return areaB - areaA;
      }),
    [version.objects]
  );

  const selectedLayer =
    activeLayers.find((l) => l.id === selectedLayerId) ?? null;

  const selectedObject: DetectedObject | null =
    version.objects.find((o) => o.id === activeObjectId) ?? null;

  const activeBox: NormalizedBox | null =
    selectedObject?.box ?? customBox ?? null;

  const hasSelection = Boolean(activeBox || brushMaskDataUrl);
  const targetLabel = selectedObject?.label ?? (brushMaskDataUrl ? 'Masked Area' : 'Selected Area');

  // Clear brush canvas when brushMaskDataUrl is cleared externally
  useEffect(() => {
    if (!brushMaskDataUrl && brushCanvasRef.current) {
      const ctx = brushCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, brushCanvasRef.current.width, brushCanvasRef.current.height);
    }
  }, [brushMaskDataUrl]);

  const clientToNormalized = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { nx: 0, ny: 0 };
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1000, Math.round(((clientX - rect.left) / rect.width) * 1000)));
    const ny = Math.max(0, Math.min(1000, Math.round(((clientY - rect.top) / rect.height) * 1000)));
    return { nx, ny };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (contextMenu) setContextMenu(null);
    if (busy || compareActive) return;

    if (mode === 'wand') {
      const { nx, ny } = clientToNormalized(e.clientX, e.clientY);
      onPointDetect(nx, ny);
      return;
    }

    if (mode === 'move' && selectedLayer) {
      setMoveDragStart({
        clientX: e.clientX,
        clientY: e.clientY,
        origOffsetX: selectedLayer.offsetX ?? 0,
        origOffsetY: selectedLayer.offsetY ?? 0,
      });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (mode === 'box') {
      const { nx, ny } = clientToNormalized(e.clientX, e.clientY);
      setDragBoxStart({ x: nx, y: ny });
      setDraftBox([ny, nx, ny, nx]);
      onSelectObject(null);
      onSetBrushMask(null);
      onSelectTool(null);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (mode === 'brush' && brushCanvasRef.current && stageRef.current) {
      setIsPainting(true);
      onSelectObject(null);
      onSetCustomBox(null);
      onSelectTool(null);
      const canvas = brushCanvasRef.current;
      const rect = stageRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255, 46, 99, 0.85)';
        ctx.lineWidth = Math.max(24, Math.round(canvas.width * 0.032));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 0.1, y + 0.1);
        ctx.stroke();
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Select mode: clicking empty canvas clears selection
    onSelectObject(null);
    onSetCustomBox(null);
    onSetBrushMask(null);
    onSelectTool(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'move' && moveDragStart && selectedLayer && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const dxPct = ((e.clientX - moveDragStart.clientX) / rect.width) * 100;
      const dyPct = ((e.clientY - moveDragStart.clientY) / rect.height) * 100;
      onUpdateLayerTransform(selectedLayer.id, {
        offsetX: Math.round((moveDragStart.origOffsetX + dxPct) * 10) / 10,
        offsetY: Math.round((moveDragStart.origOffsetY + dyPct) * 10) / 10,
      });
      return;
    }

    if (mode === 'box' && dragBoxStart) {
      const { nx, ny } = clientToNormalized(e.clientX, e.clientY);
      setDraftBox([
        Math.min(dragBoxStart.y, ny),
        Math.min(dragBoxStart.x, nx),
        Math.max(dragBoxStart.y, ny),
        Math.max(dragBoxStart.x, nx),
      ]);
      return;
    }

    if (mode === 'brush' && isPainting && brushCanvasRef.current && stageRef.current) {
      const canvas = brushCanvasRef.current;
      const rect = stageRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }
  };

  const handleStagePointerUp = () => {
    if (mode === 'move' && moveDragStart) {
      setMoveDragStart(null);
      return;
    }

    if (mode === 'box' && dragBoxStart && draftBox) {
      setDragBoxStart(null);
      const [ymin, xmin, ymax, xmax] = draftBox;
      if (ymax - ymin > 20 && xmax - xmin > 20) {
        onSetCustomBox(draftBox);
      } else {
        onSetCustomBox(null);
        onSelectTool(null);
      }
      setDraftBox(null);
      return;
    }

    if (mode === 'brush' && isPainting && brushCanvasRef.current) {
      setIsPainting(false);
      onSetBrushMask(brushCanvasRef.current.toDataURL('image/png'));
    }
  };

  // Compute toolbar anchor position in %
  const toolbarAnchor = activeBox
    ? {
        x: (activeBox[1] + activeBox[3]) / 20,
        y: activeBox[0] / 10,
      }
    : { x: 50, y: 18 };

  const displayBox = draftBox ?? activeBox;

  return (
    <main
      className={`relative flex flex-1 items-center justify-center overflow-hidden bg-transparent p-8 pb-24 ${
        panDragStart ? 'cursor-grabbing' : spaceHeld ? 'cursor-grab' : ''
      }`}
      onDoubleClick={(e) => {
        if (e.target === e.currentTarget) resetViewport();
      }}
      onPointerDown={(e) => {
        if (spaceHeld || e.button === 1) {
          e.preventDefault();
          setPanDragStart({
            clientX: e.clientX,
            clientY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          });
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }}
      onPointerMove={(e) => {
        if (panDragStart) {
          setPan({
            x: panDragStart.origX + (e.clientX - panDragStart.clientX),
            y: panDragStart.origY + (e.clientY - panDragStart.clientY),
          });
        }
      }}
      onPointerUp={() => {
        if (panDragStart) setPanDragStart(null);
      }}
      onWheel={(e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          stepZoom(e.deltaY < 0 ? 0.12 : -0.12);
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith('image/')) {
          onUploadFile(file);
        }
      }}
    >
      {/* Drag-and-drop overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none absolute inset-4 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#FFE629] bg-black/70 backdrop-blur-sm">
          <Upload className="h-10 w-10 text-[#FFE629]" />
          <p className="mt-3 text-sm font-semibold text-white">
            Drop image to open in OpenBananaFlow
          </p>
        </div>
      )}

      {/* Minimal Floating Zoom Pill (Bottom-Left, aligned with TopBar px-5 & BottomDock bottom-5) */}
      <div
        className="pointer-events-auto absolute bottom-5 left-5 z-20 flex items-center gap-0.5 rounded-full bg-[#16161b]/78 p-1 text-[11px] font-medium text-zinc-300 ring-1 ring-white/[0.08] shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-2xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => stepZoom(-0.25)}
          className="flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-white/10 hover:text-white active:scale-95"
          title="Zoom out"
        >
          <Minus className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={resetViewport}
          className="min-w-[42px] rounded-full px-1.5 py-0.5 font-mono text-[10px] text-zinc-200 transition hover:bg-white/10 hover:text-white"
          title="Reset zoom to 100% (Double-click backdrop)"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => stepZoom(0.25)}
          className="flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-white/10 hover:text-white active:scale-95"
          title="Zoom in"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      {/* Centered Image Stage */}
      <div
        ref={stageRef}
        onPointerDown={(e) => {
          if (spaceHeld || e.button === 1) return;
          handleStagePointerDown(e);
        }}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onContextMenu={(e) => {
          if (mode !== 'select' || compareActive || busy) return;
          const { nx, ny } = clientToNormalized(e.clientX, e.clientY);
          const hits = orderedObjects
            .filter((obj) => {
              const [ymin, xmin, ymax, xmax] = obj.box;
              return ny >= ymin && ny <= ymax && nx >= xmin && nx <= xmax;
            })
            .reverse();
          if (hits.length > 0) {
            e.preventDefault();
            setContextMenu({
              xPercent: Math.max(12, Math.min(82, nx / 10)),
              yPercent: Math.max(10, Math.min(82, ny / 10)),
              hits,
            });
          }
        }}
        onWheel={(e) => {
          if (mode === 'move' && selectedLayer) {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.05 : -0.05;
            const nextScale = Math.max(
              0.2,
              Math.min(3, Math.round(((selectedLayer.scale ?? 1) + delta) * 100) / 100)
            );
            onUpdateLayerTransform(selectedLayer.id, { scale: nextScale });
          }
        }}
        className={`relative max-h-full max-w-full select-none rounded-2xl ring-1 ring-white/15 shadow-[0_32px_90px_rgba(0,0,0,0.72)] ${
          panDragStart ? '' : 'transition-transform duration-150 ease-out'
        } ${baseVisible ? 'bg-zinc-950' : 'checkerboard'} ${
          spaceHeld
            ? 'cursor-grab'
            : mode === 'box' || mode === 'brush' || mode === 'wand'
              ? 'cursor-crosshair'
              : mode === 'move'
                ? 'cursor-move'
                : 'cursor-default'
        }`}
        style={
          {
            aspectRatio: `${version.width} / ${version.height}`,
            maxHeight: '100%',
            maxWidth: '100%',
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            '--stage-zoom': String(zoom),
          } as React.CSSProperties
        }
      >
        {/* Base Image */}
        <img
          src={version.dataUrl}
          alt={version.actionLabel}
          draggable={false}
          className={`h-full w-full rounded-xl object-contain transition-opacity ${
            baseVisible ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Live Composited Visible RGBA Layers */}
        {activeLayers
          .filter((l) => l.visible)
          .map((layer) => (
            <img
              key={layer.id}
              src={layer.dataUrl}
              alt={layer.label}
              draggable={false}
              className="pointer-events-none absolute inset-0 z-[5] h-full w-full rounded-xl object-contain"
              style={{
                opacity: layer.opacity ?? 1,
                mixBlendMode: toCssBlendMode(layer.blendMode),
                transform: `translate(${layer.offsetX ?? 0}%, ${layer.offsetY ?? 0}%) scale(${layer.scale ?? 1})`,
              }}
            />
          ))}

        {/* Move Mode HUD Hint */}
        {mode === 'move' && selectedLayer && !busy && (
          <div
            className="pointer-events-auto absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#FFE629]/45 bg-black/80 py-1 pl-3 pr-1.5 text-[11px] font-medium text-[#FFE629] shadow-lg backdrop-blur-md"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span>Moving &ldquo;{selectedLayer.label}&rdquo; · Drag / Scroll</span>
            <button
              type="button"
              onClick={onExitMoveMode}
              className="rounded-full bg-[#FFE629] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-950 transition hover:bg-[#ffec5c]"
            >
              Done
            </button>
          </div>
        )}

        {/* Wand Mode HUD Hint */}
        {mode === 'wand' && !busy && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border border-cyan-400/45 bg-black/75 px-3 py-1 text-[11px] font-medium text-cyan-200 backdrop-blur-md">
            Magic Point · Click any detail (glasses, top, mug, text) to isolate
          </div>
        )}

        {/* Before / After Compare Overlay */}
        {compareActive && (
          <div className="absolute inset-0 z-20 overflow-hidden rounded-xl">
            <div
              className="absolute inset-y-0 left-0 overflow-hidden border-r-2 border-[#FFE629]"
              style={{ width: `${comparePercent}%` }}
            >
              <img
                src={originalVersion.dataUrl}
                alt="Original"
                draggable={false}
                className="h-full max-w-none object-contain"
                style={{ width: stageRef.current?.clientWidth || '100%' }}
              />
              <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                Original
              </span>
            </div>
            <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-[#FFE629] backdrop-blur-sm">
              Current
            </span>
            <input
              type="range"
              min={2}
              max={98}
              value={comparePercent}
              onChange={(e) => setComparePercent(Number(e.target.value))}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
            />
          </div>
        )}

        {/* Freehand Brush Canvas Overlay */}
        <canvas
          ref={brushCanvasRef}
          width={version.width}
          height={version.height}
          className={`pointer-events-none absolute inset-0 z-10 h-full w-full rounded-xl opacity-55 ${
            mode === 'brush' || brushMaskDataUrl ? 'block' : 'hidden'
          }`}
        />

        {/* Detected Object Hover & Click Hotspots (largest-first so smaller details sit on top) */}
        {mode === 'select' && !compareActive && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-xl">
            {orderedObjects.map((obj, idx) => {
              const [ymin, xmin, ymax, xmax] = obj.box;
              const isSelected = obj.id === activeObjectId;
              const isHovered =
                obj.id === hoveredObjectId || obj.id === externalHoveredObjectId;
              const zIndex =
                obj.id === externalHoveredObjectId
                  ? orderedObjects.length + 10
                  : idx + 1;
              return (
                <button
                  key={obj.id}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (contextMenu) setContextMenu(null);
                  }}
                  onMouseEnter={() => setHoveredObjectId(obj.id)}
                  onMouseLeave={() =>
                    setHoveredObjectId((prev) => (prev === obj.id ? null : prev))
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    setContextMenu(null);
                    onSetCustomBox(null);
                    onSetBrushMask(null);
                    onSelectObject(obj.id);
                  }}
                  style={{
                    top: `${ymin / 10}%`,
                    left: `${xmin / 10}%`,
                    height: `${(ymax - ymin) / 10}%`,
                    width: `${(xmax - xmin) / 10}%`,
                    zIndex,
                  }}
                  className={`pointer-events-auto absolute rounded-xl transition-all duration-200 ease-out ${
                    obj.maskDataUrl
                      ? 'border border-transparent'
                      : isSelected
                        ? 'border-[1.5px] border-white bg-white/[0.11] shadow-[0_0_24px_rgba(255,255,255,0.24),inset_0_0_20px_rgba(255,255,255,0.14)]'
                        : isHovered
                          ? 'border-[1.5px] border-white/90 bg-white/[0.13] shadow-[0_0_20px_rgba(255,255,255,0.18)] backdrop-blur-[0.5px]'
                          : 'border border-transparent hover:border-white/45'
                  }`}
                >
                  {obj.maskDataUrl && (isHovered || isSelected) && (
                    <img
                      src={obj.maskDataUrl}
                      alt=""
                      draggable={false}
                      className={`pointer-events-none absolute inset-0 h-full w-full object-fill transition-opacity ${
                        isSelected ? 'opacity-100 drop-shadow-[0_0_6px_rgba(255,255,255,0.65)]' : 'opacity-85'
                      }`}
                    />
                  )}
                  {(isHovered || isSelected) && (
                    <span
                      className={`pointer-events-none absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[#16161d]/90 px-2.5 py-0.5 text-[11px] font-medium text-white shadow-xl backdrop-blur-xl ${
                        ymax - ymin < 95 ? '-top-7' : 'top-1/2 -translate-y-1/2'
                      }`}
                      style={{
                        transform:
                          ymax - ymin < 95
                            ? 'translateX(-50%) scale(calc(1 / var(--stage-zoom, 1)))'
                            : 'translate(-50%, -50%) scale(calc(1 / var(--stage-zoom, 1)))',
                      }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#FFE629]" />
                      <span>{obj.label}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Active Custom Box / Draft Box Overlay */}
        {displayBox && !selectedObject && !compareActive && (
          <div
            className="pointer-events-none absolute z-10 rounded-2xl border-2 border-[#FFE629] bg-[#FFE629]/12 shadow-[0_0_0_2px_rgba(0,0,0,0.35)]"
            style={{
              top: `${displayBox[0] / 10}%`,
              left: `${displayBox[1] / 10}%`,
              height: `${(displayBox[2] - displayBox[0]) / 10}%`,
              width: `${(displayBox[3] - displayBox[1]) / 10}%`,
            }}
          />
        )}

        {/* Live Color Preview Tint Overlay when Color Picker is open */}
        {activeTool === 'color' && activeBox && !busy && (
          <div
            className="pointer-events-none absolute z-10 rounded-2xl mix-blend-color transition-colors duration-75"
            style={{
              top: `${activeBox[0] / 10}%`,
              left: `${activeBox[1] / 10}%`,
              height: `${(activeBox[2] - activeBox[0]) / 10}%`,
              width: `${(activeBox[3] - activeBox[1]) / 10}%`,
              backgroundColor: previewHex,
              opacity: 0.72,
              ...(selectedObject?.rawMaskDataUrl
                ? {
                    WebkitMaskImage: `url(${selectedObject.rawMaskDataUrl})`,
                    maskImage: `url(${selectedObject.rawMaskDataUrl})`,
                    WebkitMaskSize: '100% 100%',
                    maskSize: '100% 100%',
                    WebkitMaskRepeat: 'no-repeat',
                    maskRepeat: 'no-repeat',
                  }
                : {}),
            }}
          />
        )}

        {/* Processing Shimmer Overlay */}
        {busy && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden rounded-xl bg-black/30 backdrop-blur-[1px]">
            {activeBox && (
              <div
                className="absolute overflow-hidden rounded-2xl border-2 border-[#FFE629]"
                style={{
                  top: `${activeBox[0] / 10}%`,
                  left: `${activeBox[1] / 10}%`,
                  height: `${(activeBox[2] - activeBox[0]) / 10}%`,
                  width: `${(activeBox[3] - activeBox[1]) / 10}%`,
                }}
              >
                <div className="scan-shimmer h-1/2 w-full bg-gradient-to-b from-transparent via-[#FFE629]/35 to-transparent" />
              </div>
            )}
            <div className="flex items-center gap-2.5 rounded-full border border-white/15 bg-[#18181e]/95 px-4 py-2 text-xs font-medium text-white shadow-2xl">
              <Loader2 className="h-4 w-4 animate-spin text-[#FFE629]" />
              <span>{busyLabel}</span>
            </div>
          </div>
        )}

        {/* Photoshop-style Right-Click Overlapping Element Picker */}
        {contextMenu && (
          <div
            className="flow-pop pointer-events-auto absolute z-40 min-w-[180px] rounded-xl border border-white/15 bg-[#191920]/96 p-1.5 shadow-2xl backdrop-blur-2xl"
            style={{
              left: `${contextMenu.xPercent}%`,
              top: `${contextMenu.yPercent}%`,
              transform: 'scale(calc(1 / var(--stage-zoom, 1)))',
              transformOrigin: 'top left',
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Select Element ({contextMenu.hits.length})
            </div>
            <div className="max-h-48 space-y-0.5 overflow-y-auto">
              {contextMenu.hits.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onMouseEnter={() => setHoveredObjectId(hit.id)}
                  onMouseLeave={() => setHoveredObjectId(null)}
                  onClick={() => {
                    setContextMenu(null);
                    onSetCustomBox(null);
                    onSetBrushMask(null);
                    onSelectObject(hit.id);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-zinc-100 transition hover:bg-[#FFE629] hover:text-zinc-950"
                >
                  <span className="truncate font-medium">{hit.label}</span>
                  {hit.category && (
                    <span className="shrink-0 text-[9px] uppercase opacity-65">
                      {hit.category}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Floating 4-Icon Action Toolbar */}
        {hasSelection && !compareActive && !busy && (
          <FloatingToolbar
            anchorXPercent={toolbarAnchor.x}
            anchorYPercent={toolbarAnchor.y}
            targetLabel={targetLabel}
            activeTool={activeTool}
            busy={busy}
            previewHex={previewHex}
            onSelectTool={onSelectTool}
            onPreviewHexChange={onPreviewHexChange}
            onSubmitEdit={onSubmitEdit}
            onSubmitRecolor={onSubmitRecolor}
            onRemoveBackground={onRemoveBackground}
            onExtractLayer={onExtractLayer}
            onSplitLayers={onSplitLayers}
            onErase={onErase}
            onCloseSelection={() => {
              onSelectTool(null);
              onSelectObject(null);
              onSetCustomBox(null);
              onSetBrushMask(null);
            }}
          />
        )}
      </div>
    </main>
  );
}
