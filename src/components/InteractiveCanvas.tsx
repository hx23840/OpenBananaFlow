import { useEffect, useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import type {
  CanvasMode,
  DetectedObject,
  FloatingTool,
  HistoryVersion,
  NormalizedBox,
} from '../types/editor';
import { FloatingToolbar } from './FloatingToolbar';

interface InteractiveCanvasProps {
  version: HistoryVersion;
  originalVersion: HistoryVersion;
  ambientColor: string;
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
  ambientColor,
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
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);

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
    if (busy || compareActive) return;
    if (mode === 'box') {
      const { nx, ny } = clientToNormalized(e.clientX, e.clientY);
      setDragBoxStart({ x: nx, y: ny });
      setDraftBox([ny, nx, ny, nx]);
      onSelectObject(null);
      onSetBrushMask(null);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (mode === 'brush' && brushCanvasRef.current && stageRef.current) {
      setIsPainting(true);
      onSelectObject(null);
      onSetCustomBox(null);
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
    onSelectTool(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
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
    if (mode === 'box' && dragBoxStart && draftBox) {
      setDragBoxStart(null);
      const [ymin, xmin, ymax, xmax] = draftBox;
      if (ymax - ymin > 20 && xmax - xmin > 20) {
        onSetCustomBox(draftBox);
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
      className="relative flex flex-1 items-center justify-center overflow-hidden p-6 pb-20 transition-colors duration-700"
      style={{
        background: `radial-gradient(ellipse at 45% 20%, ${ambientColor} 0%, #1b171b 58%, #121216 100%)`,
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

      {/* Centered Image Stage */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        className={`relative max-h-full max-w-full select-none rounded-2xl border-4 border-white/90 bg-zinc-900 shadow-[0_24px_80px_rgba(0,0,0,0.65)] ${
          mode === 'box' || mode === 'brush' ? 'cursor-crosshair' : 'cursor-default'
        }`}
        style={{
          aspectRatio: `${version.width} / ${version.height}`,
          maxHeight: 'calc(100vh - 156px)',
          maxWidth: 'calc(100vw - 190px)',
        }}
      >
        {/* Base Image */}
        <img
          src={version.dataUrl}
          alt={version.actionLabel}
          draggable={false}
          className="h-full w-full rounded-xl object-contain"
        />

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

        {/* Detected Object Hover & Click Hotspots */}
        {mode === 'select' && !compareActive && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-xl">
            {version.objects.map((obj) => {
              const [ymin, xmin, ymax, xmax] = obj.box;
              const isSelected = obj.id === activeObjectId;
              const isHovered = obj.id === hoveredObjectId;
              return (
                <button
                  key={obj.id}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseEnter={() => setHoveredObjectId(obj.id)}
                  onMouseLeave={() =>
                    setHoveredObjectId((prev) => (prev === obj.id ? null : prev))
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetCustomBox(null);
                    onSetBrushMask(null);
                    onSelectObject(obj.id);
                  }}
                  style={{
                    top: `${ymin / 10}%`,
                    left: `${xmin / 10}%`,
                    height: `${(ymax - ymin) / 10}%`,
                    width: `${(xmax - xmin) / 10}%`,
                  }}
                  className={`pointer-events-auto absolute rounded-2xl transition-all duration-150 ${
                    isSelected
                      ? 'border-2 border-white bg-white/12 shadow-[0_0_0_2px_rgba(255,255,255,0.25),inset_0_0_24px_rgba(255,255,255,0.18)]'
                      : isHovered
                        ? 'border-2 border-white/85 bg-white/16 backdrop-blur-[1px]'
                        : 'border border-transparent hover:border-white/50'
                  }`}
                >
                  {(isHovered || isSelected) && (
                    <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#202026]/88 px-2.5 py-1 text-xs font-medium text-white shadow-lg backdrop-blur-md">
                      {obj.label}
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
