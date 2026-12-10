import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock';
import { InteractiveCanvas } from './components/InteractiveCanvas';
import { SettingsModal } from './components/SettingsModal';
import { StudioPanel, type StudioTab } from './components/StudioPanel';
import { TopBar, type HostedSessionInfo } from './components/TopBar';
import {
  compositeVersionWithLayers,
  extractAmbientColor,
  fileToCompressedDataUrl,
  loadImage,
} from './lib/canvas-utils';
import { createDemoAsset } from './lib/demo-asset';
import { downloadDataUrl, exportMultiLayerPsd } from './lib/psd-export';
import {
  detectObjectAtPoint,
  detectObjects,
  extractElementsToLayers,
  identifyLayerName,
  runFlowAction,
  sortObjectsForDom,
} from './lib/providers';
import {
  IS_HOSTED_MODE,
  loadSettings,
  loadWorkspace,
  saveSettings,
  saveWorkspace,
} from './lib/storage';
import type {
  CanvasMode,
  DetectedObject,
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
        id: 'v-initial-studio',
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
  const [activeVersionId, setActiveVersionId] = useState<string>('v-initial-studio');
  const [ambientColor, setAmbientColor] = useState<string>('rgb(112, 48, 36)');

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
  const [panelOpen, setPanelOpen] = useState(true);
  const [baseVisible, setBaseVisible] = useState(true);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [hoveredObjectIdFromPanel, setHoveredObjectIdFromPanel] = useState<string | null>(null);
  const [studioTab, setStudioTab] = useState<StudioTab>('elements');
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(
    null
  );
  const [hostedSession, setHostedSession] = useState<HostedSessionInfo>({
    loaded: !IS_HOSTED_MODE,
    authenticated: false,
  });
  const workspaceHydratedRef = useRef(false);

  const refreshHostedSession = useCallback(async () => {
    if (!IS_HOSTED_MODE) return;
    try {
      const res = await fetch('/api/openbananaflow/session', {
        credentials: 'same-origin',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated?: boolean;
        email?: string;
        credits?: number;
      };
      setHostedSession({
        loaded: true,
        authenticated: Boolean(data.authenticated),
        email: data.email,
        credits: data.credits,
      });
    } catch {
      setHostedSession((prev) => ({ ...prev, loaded: true }));
    }
  }, []);

  useEffect(() => {
    void refreshHostedSession();
  }, [refreshHostedSession]);

  useEffect(() => {
    if (IS_HOSTED_MODE && !busy) {
      void refreshHostedSession();
    }
  }, [busy, refreshHostedSession]);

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
      try {
        const saved = await loadWorkspace();
        const isOldUntouchedDemo =
          saved &&
          saved.versions.length === 1 &&
          saved.versions[0].id === 'v-initial' &&
          (saved.layers?.length ?? 0) === 0;
        if (!cancelled && saved && saved.versions.length > 0 && !isOldUntouchedDemo) {
          setVersions(
            saved.versions.map((v) => ({
              ...v,
              objects: sortObjectsForDom(v.objects ?? []),
            }))
          );
          setLayers(saved.layers ?? []);
          setActiveVersionId(
            saved.activeVersionId || saved.versions[saved.versions.length - 1].id
          );
        }
      } finally {
        if (!cancelled) {
          workspaceHydratedRef.current = true;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist workspace to IndexedDB
  useEffect(() => {
    if (!workspaceHydratedRef.current || versions.length === 0 || !activeVersionId) return;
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

  const activeLayers = useMemo(
    () => layers.filter((l) => l.parentVersionId === activeVersion?.id),
    [layers, activeVersion?.id]
  );

  const exportTargetLayers = activeLayers.length > 0 ? activeLayers : layers;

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

  // Global Flow / Photoshop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Tab') {
        e.preventDefault();
        setPanelOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (activeTool) {
          setActiveTool(null);
          return;
        }
        if (mode === 'move') {
          setMode('select');
          return;
        }
        setActiveObjectId(null);
        setCustomBox(null);
        setBrushMaskDataUrl(null);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          if (activeIndex >= 0 && activeIndex < versions.length - 1) {
            setActiveVersionId(versions[activeIndex + 1].id);
          }
        } else if (activeIndex > 0) {
          setActiveVersionId(versions[activeIndex - 1].id);
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'v') setMode('select');
      else if (k === 'w') setMode('wand');
      else if (k === 'm') setMode('box');
      else if (k === 'b') setMode('brush');
      else if (k === 'c' && versions.length > 1) setCompareActive((v) => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, activeTool, mode, activeIndex, versions]);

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
      setStudioTab('elements');
      showToast(note ?? `Detected ${objects.length} clickable detail elements.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Object detection failed.',
        'error'
      );
    } finally {
      setDetecting(false);
    }
  };

  const handlePointDetect = async (nx: number, ny: number) => {
    if (!activeVersion) return;
    setDetecting(true);
    try {
      const obj = await detectObjectAtPoint(activeVersion.dataUrl, nx, ny, settings);
      setVersions((prev) =>
        prev.map((v) =>
          v.id === activeVersion.id
            ? { ...v, objects: sortObjectsForDom([...v.objects, obj]) }
            : v
        )
      );
      setMode('select');
      setActiveObjectId(obj.id);
      setCustomBox(null);
      setBrushMaskDataUrl(null);
      setStudioTab('elements');
      showToast(`Isolated detail: ${obj.label}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Point detection failed.',
        'error'
      );
    } finally {
      setDetecting(false);
    }
  };

  const handleBatchExtractObjects = async (
    targets: DetectedObject[],
    alsoCleanBase: boolean
  ) => {
    if (!activeVersion || targets.length === 0) return;
    setBusy(true);
    setBusyLabel(`Extracting 1/${targets.length}: ${targets[0].label}…`);
    try {
      const res = await extractElementsToLayers({
        baseDataUrl: activeVersion.dataUrl,
        width: activeVersion.width,
        height: activeVersion.height,
        targets,
        settings,
        alsoCleanBase,
        onProgress: (done, total, label) => {
          setBusyLabel(
            done < total
              ? `Extracting ${done + 1}/${total}: ${label}…`
              : `${label}`
          );
        },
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
          objects: activeVersion.objects,
          createdAt: Date.now(),
        };
        setVersions((prev) => [...prev, nextVersion]);
        setActiveVersionId(nextId);
        targetParentId = nextId;
      }

      if (res.extractedLayers && res.extractedLayers.length > 0) {
        const baseTs = Date.now();
        const newLayers: ExtractedLayer[] = res.extractedLayers.map((item, idx) => ({
          id: `layer-${baseTs}-${idx}`,
          parentVersionId: targetParentId,
          label: item.label,
          dataUrl: item.dataUrl,
          box: item.box,
          createdAt: baseTs + idx,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          offsetX: 0,
          offsetY: 0,
          scale: 1,
        }));
        setLayers((prev) => [...prev, ...newLayers]);
        setSelectedLayerId(newLayers[newLayers.length - 1].id);
        setStudioTab('layers');
      }

      showToast(`Extracted ${targets.length} RGBA layer(s).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Layer extraction failed.', 'error');
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleRenameLayer = (layerId: string, label: string) => {
    setLayers((prev) => prev.map((l) => (l.id === layerId ? { ...l, label } : l)));
  };

  const handleUpdateLayer = (
    layerId: string,
    patch: Partial<Pick<ExtractedLayer, 'opacity' | 'blendMode' | 'offsetX' | 'offsetY' | 'scale'>>
  ) => {
    setLayers((prev) =>
      prev.map((l) => (l.id === layerId ? { ...l, ...patch } : l))
    );
  };

  const handleMoveLayerOrder = (layerId: string, direction: 'up' | 'down') => {
    setLayers((prev) => {
      const target = prev.find((l) => l.id === layerId);
      if (!target) return prev;
      const sameParentIndices: number[] = [];
      prev.forEach((l, idx) => {
        if (l.parentVersionId === target.parentVersionId) sameParentIndices.push(idx);
      });
      const pos = sameParentIndices.findIndex((i) => prev[i].id === layerId);
      if (pos === -1) return prev;
      // 'up' means closer to front (later index in array); 'down' means closer to back (earlier index)
      const swapPos = direction === 'up' ? pos + 1 : pos - 1;
      if (swapPos < 0 || swapPos >= sameParentIndices.length) return prev;
      const next = [...prev];
      const idxA = sameParentIndices[pos];
      const idxB = sameParentIndices[swapPos];
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      return next;
    });
  };

  const handleDuplicateLayer = (layerId: string) => {
    setLayers((prev) => {
      const target = prev.find((l) => l.id === layerId);
      if (!target) return prev;
      const copy: ExtractedLayer = {
        ...target,
        id: `layer-${Date.now()}`,
        label: `${target.label} copy`,
        offsetX: (target.offsetX ?? 0) + 2,
        offsetY: (target.offsetY ?? 0) + 2,
        createdAt: Date.now(),
      };
      setSelectedLayerId(copy.id);
      return [...prev, copy];
    });
  };

  const handleAutoNameLayers = async () => {
    if (activeLayers.length === 0) return;
    setBusy(true);
    setBusyLabel(`Naming ${activeLayers.length} layer(s) by object…`);
    try {
      const updates = await Promise.all(
        activeLayers.map(async (layer) => {
          const nextName = await identifyLayerName({
            layerDataUrl: layer.dataUrl,
            settings,
            detectedObjects: activeVersion?.objects,
            fallbackName: layer.label,
          });
          return { id: layer.id, label: nextName };
        })
      );
      const map = new Map(updates.map((u) => [u.id, u.label]));
      setLayers((prev) =>
        prev.map((l) => (map.has(l.id) ? { ...l, label: map.get(l.id)! } : l))
      );
      showToast(`Named ${updates.length} layer(s) by visual object.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Auto-naming failed.', 'error');
    } finally {
      setBusy(false);
      setBusyLabel('');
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
      decompose_layers: `${engineTag} · Decomposing scene layers (RGBA)…`,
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
        objectMaskDataUrl: selectedObj?.rawMaskDataUrl ?? null,
        detectedObjects: activeVersion.objects,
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

      if (res.extractedLayers && res.extractedLayers.length > 0) {
        const baseTs = Date.now();
        const newLayers: ExtractedLayer[] = res.extractedLayers.map((item, idx) => ({
          id: `layer-${baseTs}-${idx}`,
          parentVersionId: targetParentId,
          label: item.label,
          dataUrl: item.dataUrl,
          box: item.box,
          createdAt: baseTs + idx,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          offsetX: 0,
          offsetY: 0,
          scale: 1,
        }));
        setLayers((prev) => [...prev, ...newLayers]);
        setSelectedLayerId(newLayers[newLayers.length - 1].id);
        setStudioTab('layers');
      } else if (res.extractedLayerDataUrl) {
        const newLayer: ExtractedLayer = {
          id: `layer-${Date.now()}`,
          parentVersionId: targetParentId,
          label:
            res.extractedLayerLabel ??
            (action === 'remove_bg' ? 'Foreground' : targetLabel),
          dataUrl: res.extractedLayerDataUrl,
          box: targetBox ?? undefined,
          createdAt: Date.now(),
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          offsetX: 0,
          offsetY: 0,
          scale: 1,
        };
        setLayers((prev) => [...prev, newLayer]);
        setSelectedLayerId(newLayer.id);
        setStudioTab('layers');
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
      await exportMultiLayerPsd(activeVersion, exportTargetLayers, { baseVisible });
      showToast('Exported multi-layer Photoshop (.PSD) file.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PSD export failed.', 'error');
    } finally {
      setExportingPsd(false);
    }
  };

  const handleExportPng = async () => {
    if (!activeVersion) return;
    const visibleActive = activeLayers.filter((l) => l.visible);
    if (visibleActive.length > 0 || !baseVisible) {
      const composited = await compositeVersionWithLayers(
        activeVersion.dataUrl,
        visibleActive,
        activeVersion.width,
        activeVersion.height,
        baseVisible
      );
      downloadDataUrl(composited, `openbananaflow-${activeVersion.id}.png`);
      return;
    }
    downloadDataUrl(activeVersion.dataUrl, `openbananaflow-${activeVersion.id}.png`);
  };

  const handleExportLayers = () => {
    exportTargetLayers.forEach((layer, idx) => {
      downloadDataUrl(
        layer.dataUrl,
        `openbananaflow-layer-${idx + 1}-${layer.label.toLowerCase().replace(/\s+/g, '-')}.png`
      );
    });
    showToast(`Downloaded ${exportTargetLayers.length} transparent PNG layer(s).`);
  };

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden text-zinc-100 transition-colors duration-1000"
      style={{
        background: `radial-gradient(ellipse at 44% 22%, ${ambientColor} 0%, #131217 52%, #0a0a0d 100%)`,
      }}
    >
      <TopBar
        settings={settings}
        hostedSession={hostedSession}
        activeVersion={activeVersion}
        layers={exportTargetLayers}
        panelOpen={panelOpen}
        onTogglePanel={() => setPanelOpen((v) => !v)}
        onUploadFile={(f) => void handleUploadFile(f)}
        onOpenSettings={() => setSettingsOpen(true)}
        onExportPng={() => void handleExportPng()}
        onExportPsd={() => void handleExportPsd()}
        onExportLayers={handleExportLayers}
        exportingPsd={exportingPsd}
      />

      <div className="relative flex flex-1 overflow-hidden">
        <div className="relative flex flex-1 overflow-hidden">
          {activeVersion && versions[0] && (
            <InteractiveCanvas
              version={activeVersion}
              originalVersion={versions[0]}
              activeLayers={activeLayers}
              baseVisible={baseVisible}
              selectedLayerId={selectedLayerId}
              externalHoveredObjectId={hoveredObjectIdFromPanel}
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
              onPointDetect={(nx, ny) => void handlePointDetect(nx, ny)}
              onUpdateLayerTransform={handleUpdateLayer}
              onExitMoveMode={() => setMode('select')}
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

          <BottomDock
            mode={mode}
            onChangeMode={(next) => {
              setMode(next);
              setActiveTool(null);
              if (next !== 'select') setActiveObjectId(null);
            }}
            onDetectObjects={() => void handleDetectObjects()}
            onDecomposeLayers={() => void executeAction('decompose_layers')}
            detecting={detecting}
            busy={busy}
            objectCount={activeVersion?.objects.length ?? 0}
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
        </div>

        <StudioPanel
          open={panelOpen}
          activeTab={studioTab}
          onChangeTab={setStudioTab}
          versions={versions}
          activeVersion={activeVersion}
          activeVersionId={activeVersionId}
          activeLayers={activeLayers}
          selectedLayerId={selectedLayerId}
          activeObjectId={activeObjectId}
          baseVisible={baseVisible}
          busy={busy}
          exportingPsd={exportingPsd}
          onSelectVersion={(id) => {
            setActiveVersionId(id);
            setActiveObjectId(null);
            setActiveTool(null);
            setSelectedLayerId(null);
          }}
          onSelectObject={(id) => {
            setMode('select');
            setActiveObjectId(id);
            setCustomBox(null);
            setBrushMaskDataUrl(null);
          }}
          onHoverObject={setHoveredObjectIdFromPanel}
          onExtractSingleObject={(obj) => void handleBatchExtractObjects([obj], false)}
          onBatchExtractObjects={(objs, clean) => void handleBatchExtractObjects(objs, clean)}
          onSelectLayer={setSelectedLayerId}
          onToggleLayerVisibility={(layerId) =>
            setLayers((prev) =>
              prev.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l))
            )
          }
          onToggleBaseVisibility={() => setBaseVisible((v) => !v)}
          onRenameLayer={handleRenameLayer}
          onUpdateLayer={handleUpdateLayer}
          onMoveLayerOrder={handleMoveLayerOrder}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={(layerId) => {
            setLayers((prev) => prev.filter((l) => l.id !== layerId));
            setSelectedLayerId((prev) => (prev === layerId ? null : prev));
          }}
          onAutoNameLayers={() => void handleAutoNameLayers()}
          onEnterMoveMode={(layerId) => {
            setSelectedLayerId(layerId);
            setMode('move');
            setActiveObjectId(null);
            setActiveTool(null);
          }}
          onExportPsd={() => void handleExportPsd()}
        />
      </div>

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
          className={`flow-toast fixed left-1/2 top-16 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-medium shadow-2xl backdrop-blur-2xl ${
            toast.kind === 'error'
              ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
              : 'border-white/15 bg-[#1b1b23]/92 text-zinc-100'
          }`}
        >
          <span>{toast.text}</span>
          {IS_HOSTED_MODE && toast.kind === 'error' && /sign in|AUTH_REQUIRED|401/i.test(toast.text) && (
            <a
              href="/auth/login?callbackUrl=/OpenBananaFlow/"
              className="rounded-full bg-[#FFE629] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-950 hover:bg-[#ffed5c]"
            >
              Sign in
            </a>
          )}
          {IS_HOSTED_MODE && toast.kind === 'error' && /credit|INSUFFICIENT_CREDITS|402/i.test(toast.text) && (
            <a
              href="/pricing?returnTo=/OpenBananaFlow/"
              className="rounded-full bg-[#FFE629] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-950 hover:bg-[#ffed5c]"
            >
              Get Credits
            </a>
          )}
        </div>
      )}
    </div>
  );
}
export default App;
