import { useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  ImagePlus,
  Layers,
  Settings,
  Sparkles,
  ChevronDown,
  FileImage,
} from 'lucide-react';
import type { ExtractedLayer, HistoryVersion, ProviderSettings } from '../types/editor';

interface TopBarProps {
  settings: ProviderSettings;
  activeVersion: HistoryVersion | null;
  layers: ExtractedLayer[];
  onUploadFile: (file: File) => void;
  onOpenSettings: () => void;
  onExportPng: () => void;
  onExportPsd: () => void;
  onExportLayers: () => void;
  exportingPsd: boolean;
}

export function TopBar({
  settings,
  activeVersion,
  layers,
  onUploadFile,
  onOpenSettings,
  onExportPng,
  onExportPsd,
  onExportLayers,
  exportingPsd,
}: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const providerLabel =
    settings.provider === 'gemini'
      ? `Gemini · ${settings.geminiImageModel.replace('gemini-', '')}`
      : settings.provider === 'apimart'
        ? `APIMart · ${settings.apimartModel}`
        : 'Demo Mode';

  const providerDotColor =
    settings.provider === 'demo' ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#121216]/85 px-4 backdrop-blur-xl">
      {/* Left: Brand + Upload */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE629] to-amber-500 text-zinc-950 shadow-sm shadow-[#FFE629]/25">
            <Layers className="h-4.5 w-4.5 stroke-[2.3]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight text-white">
              OpenBananaFlow
            </span>
            <span className="hidden rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-zinc-400 sm:inline-block">
              Apache-2.0
            </span>
          </div>
        </div>

        <div className="h-4 w-px bg-white/10" />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/12 hover:text-white"
        >
          <ImagePlus className="h-3.5 w-3.5 text-[#FFE629]" />
          <span>Upload Image</span>
        </button>
      </div>

      {/* Right: Provider Pill + Export + Hosted CTA */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-2 rounded-full border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/12"
          title="Configure BYOK API Key (Gemini / APIMart)"
        >
          <span className={`h-2 w-2 rounded-full ${providerDotColor}`} />
          <span className="max-w-[170px] truncate">{providerLabel}</span>
          <Settings className="h-3.5 w-3.5 text-zinc-400" />
        </button>

        {/* Export Menu */}
        <div className="relative">
          <button
            type="button"
            disabled={!activeVersion || exportingPsd}
            onClick={() => setExportOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/12 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportingPsd ? 'Exporting…' : 'Export'}</span>
            <ChevronDown className="h-3 w-3 text-zinc-400" />
          </button>

          {exportOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setExportOpen(false)}
              />
              <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-white/12 bg-[#1c1c22]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportPng();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs text-zinc-200 transition hover:bg-white/10"
                >
                  <FileImage className="h-3.5 w-3.5 text-zinc-400" />
                  <div>
                    <div className="font-medium">Download PNG</div>
                    <div className="text-[10px] text-zinc-400">Active version image</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportPsd();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs text-zinc-200 transition hover:bg-white/10"
                >
                  <Layers className="h-3.5 w-3.5 text-[#FFE629]" />
                  <div>
                    <div className="font-medium">Export Multi-Layer PSD</div>
                    <div className="text-[10px] text-zinc-400">
                      Base + {layers.filter((l) => l.visible).length} extracted layer(s)
                    </div>
                  </div>
                </button>
                {layers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onExportLayers();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs text-zinc-200 transition hover:bg-white/10"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                    <div>
                      <div className="font-medium">Download Extracted PNGs</div>
                      <div className="text-[10px] text-zinc-400">
                        {layers.length} transparent RGBA cutout(s)
                      </div>
                    </div>
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <a
          href="https://awesomenanobanana3.com"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden items-center gap-1.5 rounded-full bg-[#FFE629] px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-[#ffec5c] md:flex"
          title="No API Key? Try Hosted Nano Banana 3 Studio"
        >
          <span>Hosted Studio</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </header>
  );
}
