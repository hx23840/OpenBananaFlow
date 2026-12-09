import { useCallback, useEffect, useMemo, useState } from 'react';
import { BottomDock } from './components/BottomDock';
import { HistoryFilmstrip } from './components/HistoryFilmstrip';
import { InteractiveCanvas } from './components/InteractiveCanvas';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import {
  extractAmbientColor,
  fileToCompressedDataUrl,
  loadImage,
} from './lib/canvas-utils';
import { createDemoAsset } from './lib/demo-asset';
import { downloadDataUrl, exportMultiLayerPsd } from './lib/psd-export';
import { detectObjects, runFlowAction } from './lib/providers';
import {
  loadSettings,
  loadWorkspace,
  saveSettings,
  saveWorkspace,
} from './lib/storage';
import type {
  CanvasMode,
  ExtractedLayer,
  FloatingTool,
  FlowActionKind,
  HistoryVersion,
  NormalizedBox,
  ProviderSettings,
} from './types/editor';

export function App() {
  const [settings, setSettings] = useState<ProviderSettings>(() => loadSettings());
  const [versions, setVersions] = useState<HistoryVersion[]>(() => {
    const demo = createDemoAsset();
    return [
      {
        id: 'v-initial',
        dataUrl: demo.dataUrl,
        width: demo.width,
        height: demo.height,
        actionLabel: 'Original',
        objects: demo.objects,
        createdAt: Date.now(),
      },
    ];
  });
  const [layers, setLayers] = useState<ExtractedLayer[]>([]);
  const [activeVersionId, setActiveVersionId] = useState<string>('v-initial');
  const [ambientColor, setAmbientColor] = useState<string>('rgb(92, 28, 34)');

  const [mode, setMode] = useState<CanvasMode>('select');
  const [activeObjectId, setActiveObjectId] = useState<string | null>(null);
  const [customBox, setCustomBox] = useState<NormalizedBox | null>(null);
  const [brushMaskDataUrl, setBrushMaskDataUrl] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<FloatingTool>(null);
  const [previewHex, setPreviewHex] = useState<string>('#10B981');

  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [exportingPsd, setExportingPsd] = useState(false);
  const [compareActive, setCompareActive] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(
    null
  );

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate previously saved workspace from IndexedDB if available
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const saved = await loadWorkspace();
      if (!cancelled && saved && saved.versions.length > 0) {
        setVersions(saved.versions);
        setLayers(saved.layers ?? []);
        setActiveVersionId(
          saved.activeVersionId || saved.versions[saved.versions.length - 1].id
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist workspace to IndexedDB
  useEffect(() => {
    if (versions.length === 0 || !activeVersionId) return;
    void saveWorkspace({ versions, layers, activeVersionId });
  }, [versions, layers, activeVersionId]);

  const activeVersion = useMemo(
    () => versions.find((v) => v.id === activeVersionId) ?? versions[0] ?? null,
    [versions, activeVersionId]
  );

  const activeIndex = useMemo(
    () => versions.findIndex((v) => v.id === activeVersionId),
    [versions, activeVersionId]
  );

  // Sample ambient backdrop color whenever active version changes
  useEffect(() => {
    if (!activeVersion?.dataUrl) return;
    let cancelled = false;
    void loadImage(activeVersion.dataUrl)
      .then((img) => {
        if (!cancelled) setAmbientColor(extractAmbientColor(img));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeVersion?.dataUrl]);

  const handleSaveSettings = (next: ProviderSettings) => {
    setSettings(next);
    saveSettings(next);
    showToast(
      next.provider === 'demo'
        ? 'Switched to local Demo Mode.'
        : `Saved ${next.provider === 'gemini' ? 'Gemini NB3' : 'APIMart'} settings.`
    );
  };

  const handleUploadFile = async (file: File) => {
    try {
      setBusy(true);
      setBusyLabel('Loading image…');
      const { dataUrl, width, height } = await fileToCompressedDataUrl(file, 2048);
      const id = `v-${Date.now()}`;
      const newVersion: HistoryVersion = {
        id,
        dataUrl,
        width,
        height,
        actionLabel: 'Original',
        objects: [],
        createdAt: Date.now(),
      };
      setVersions([newVersion]);
      setLayers([]);
      setActiveVersionId(id);
      setActiveObjectId(null);
      setCustomBox(null);
      setBrushMaskDataUrl(null);
      setActiveTool(null);
      setCompareActive(false);

      // Auto-detect objects if Gemini key is configured
      if (settings.geminiApiKey.trim()) {
        setDetecting(true);
        try {
          const { objects } = await detectObjects(dataUrl, settings);
          setVersions((prev) =>
            prev.map((v) => (v.id === id ? { ...v, objects } : v))
          );
          showToast(`Detected ${objects.length} clickable objects.`);
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Object detection failed.',
            'error'
          );
        } finally {
          setDetecting(false);
        }
      } else {
        showToast('Image loaded. Use Box / Brush, or add a Gemini key for auto-detect.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open image.', 'error');
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleDetectObjects = async () => {
    if (!activeVersion) return;
    setDetecting(true);
    try {
      const { objects, note } = await detectObjects(activeVersion.dataUrl, settings);
      setVersions((prev) =>
        prev.map((v) => (v.id === activeVersion.id ? { ...v, objects } : v))
      );
      setMode('select');
      showToast(note ?? `Detected ${objects.length} clickable objects.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Object detection failed.',
        'error'
      );
    } finally {
      setDetecting(false);
    }
  };

  const executeAction = async (
    action: FlowActionKind,
    opts?: { prompt?: string; hexColor?: string; refImage?: string | null }
  ) => {
    if (!activeVersion) return;
    const selectedObj =
      activeVersion.objects.find((o) => o.id === activeObjectId) ?? null;
    const targetBox = selectedObj?.box ?? customBox ?? null;
    const targetLabel =
      selectedObj?.label ?? (brushMaskDataUrl ? 'Masked Area' : 'Subject');

    const engineTag =
      settings.provider === 'demo'
        ? 'Demo'
        : settings.provider === 'gemini'
          ? 'NB3'
          : 'APIMart';

    const labelMap: Record<FlowActionKind, string> = {
      edit: `${engineTag} · Editing ${targetLabel}…`,
      recolor: `${engineTag} · Recoloring ${targetLabel} to ${opts?.hexColor}…`,
      extract: `${engineTag} · Extracting ${targetLabel} (RGBA)…`,
      remove_bg: `${engineTag} · Removing background (RGBA)…`,
      erase: `${engineTag} · Erasing ${targetLabel}…`,
      split_layers: `${engineTag} · Splitting ${targetLabel} + Background…`,
    };

    setBusy(true);
    setBusyLabel(labelMap[action]);
    try {
      const res = await runFlowAction({
        action,
        baseDataUrl: activeVersion.dataUrl,
        width: activeVersion.width,
        height: activeVersion.height,
        targetLabel,
        box: targetBox,
        brushMaskDataUrl,
        userPrompt: opts?.prompt,
        hexColor: opts?.hexColor,
        referenceImageDataUrl: opts?.refImage,
        settings,
      });

      let targetParentId = activeVersion.id;

      if (res.newVersionDataUrl) {
        const nextId = `v-${Date.now()}`;
        const nextVersion: HistoryVersion = {
          id: nextId,
          dataUrl: res.newVersionDataUrl,
          width: activeVersion.width,
          height: activeVersion.height,
          actionLabel: res.actionLabel,
          prompt: opts?.prompt,
          hexColor: opts?.hexColor,
          objects: activeVersion.objects,
          createdAt: Date.now(),
        };
        setVersions((prev) => [...prev, nextVersion]);
        setActiveVersionId(nextId);
        targetParentId = nextId;
      }

      if (res.extractedLayerDataUrl) {
        const newLayer: ExtractedLayer = {
          id: `layer-${Date.now()}`,
          parentVersionId: targetParentId,
          label: action === 'remove_bg' ? 'Foreground' : targetLabel,
          dataUrl: res.extractedLayerDataUrl,
          box: targetBox ?? undefined,
          createdAt: Date.now(),
          visible: true,
        };
        setLayers((prev) => [...prev, newLayer]);
      }

      setActiveTool(null);
      setActiveObjectId(null);
      setCustomBox(null);
      setBrushMaskDataUrl(null);
      showToast(`Completed: ${res.actionLabel}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleExportPsd = async () => {
    if (!activeVersion) return;
    setExportingPsd(true);
    try {
      await exportMultiLayerPsd(activeVersion, layers);
      showToast('Exported multi-layer PSD file.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PSD export failed.', 'error');
    } finally {
      setExportingPsd(false);
    }
  };

  const handleExportLayers = () => {
    layers.forEach((layer, idx) => {
      downloadDataUrl(
        layer.dataUrl,
        `openbananaflow-layer-${idx + 1}-${layer.label.toLowerCase().replace(/\s+/g, '-')}.png`
      );
    });
    showToast(`Downloaded ${layers.length} transparent PNG layer(s).`);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#101014] text-zinc-100">
      <TopBar
        settings={settings}
        activeVersion={activeVersion}
        layers={layers}
        onUploadFile={(f) => void handleUploadFile(f)}
        onOpenSettings={() => setSettingsOpen(true)}
        onExportPng={() => {
          if (activeVersion) {
            downloadDataUrl(activeVersion.dataUrl, `openbananaflow-${activeVersion.id}.png`);
          }
        }}
        onExportPsd={() => void handleExportPsd()}
        onExportLayers={handleExportLayers}
        exportingPsd={exportingPsd}
      />

      {/* Demo mode subtle hint ribbon */}
      {settings.provider === 'demo' && (
        <div className="flex shrink-0 items-center justify-center gap-2 border-b border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
          <span>
            <strong>Demo Mode:</strong> Click any object below (e.g. Cream Top, Ceramic Mug) to test HEX recolor, layer extraction &amp; PSD export.
          </span>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="rounded-full bg-amber-400/20 px-2.5 py-0.5 font-semibold text-amber-200 transition hover:bg-amber-400/35"
          >
            Add Gemini NB3 Key →
          </button>
        </div>
      )}

      <div className="relative flex flex-1 overflow-hidden">
        {activeVersion && versions[0] && (
          <InteractiveCanvas
            version={activeVersion}
            originalVersion={versions[0]}
            ambientColor={ambientColor}
            mode={mode}
            activeObjectId={activeObjectId}
            customBox={customBox}
            brushMaskDataUrl={brushMaskDataUrl}
            activeTool={activeTool}
            previewHex={previewHex}
            busy={busy}
            busyLabel={busyLabel}
            compareActive={compareActive}
            onSelectObject={(id) => {
              setActiveObjectId(id);
              if (!id) setActiveTool(null);
            }}
            onSetCustomBox={setCustomBox}
            onSetBrushMask={setBrushMaskDataUrl}
            onSelectTool={setActiveTool}
            onPreviewHexChange={setPreviewHex}
            onSubmitEdit={(prompt, refImage) =>
              void executeAction('edit', { prompt, refImage })
            }
            onSubmitRecolor={(hex) =>
              void executeAction('recolor', { hexColor: hex })
            }
            onRemoveBackground={() => void executeAction('remove_bg')}
            onExtractLayer={() => void executeAction('extract')}
            onSplitLayers={() => void executeAction('split_layers')}
            onErase={() => void executeAction('erase')}
            onUploadFile={(f) => void handleUploadFile(f)}
          />
        )}

        <HistoryFilmstrip
          versions={versions}
          layers={layers}
          activeVersionId={activeVersionId}
          onSelectVersion={(id) => {
            setActiveVersionId(id);
            setActiveObjectId(null);
            setActiveTool(null);
          }}
          onToggleLayerVisibility={(layerId) =>
            setLayers((prev) =>
              prev.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l))
            )
          }
          onDeleteLayer={(layerId) =>
            setLayers((prev) => prev.filter((l) => l.id !== layerId))
          }
        />
      </div>

      <BottomDock
        mode={mode}
        onChangeMode={(next) => {
          setMode(next);
          setActiveTool(null);
          if (next !== 'select') setActiveObjectId(null);
        }}
        onDetectObjects={() => void handleDetectObjects()}
        detecting={detecting}
        compareActive={compareActive}
        onToggleCompare={() => setCompareActive((v) => !v)}
        canUndo={activeIndex > 0}
        canRedo={activeIndex >= 0 && activeIndex < versions.length - 1}
        onUndo={() => {
          if (activeIndex > 0) setActiveVersionId(versions[activeIndex - 1].id);
        }}
        onRedo={() => {
          if (activeIndex >= 0 && activeIndex < versions.length - 1) {
            setActiveVersionId(versions[activeIndex + 1].id);
          }
        }}
        hasMultipleVersions={versions.length > 1}
      />

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Floating Toast */}
      {toast && (
        <div
          className={`fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full border px-4 py-2 text-xs font-medium shadow-2xl backdrop-blur-xl ${
            toast.kind === 'error'
              ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
              : 'border-white/15 bg-[#1d1d24]/95 text-zinc-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
export default App;
