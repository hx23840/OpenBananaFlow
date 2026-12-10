import { useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  ImagePlus,
  Layers,
  PanelRight,
  Settings,
  Sparkles,
  ChevronDown,
  FileImage,
} from 'lucide-react';
import type { ExtractedLayer, HistoryVersion, ProviderSettings } from '../types/editor';
import { IS_HOSTED_MODE } from '../lib/storage';

export interface HostedSessionInfo {
  loaded: boolean;
  authenticated: boolean;
  email?: string;
  credits?: number;
}

interface TopBarProps {
  settings: ProviderSettings;
  hostedSession?: HostedSessionInfo;
  activeVersion: HistoryVersion | null;
  layers: ExtractedLayer[];
  panelOpen: boolean;
  onTogglePanel: () => void;
  onUploadFile: (file: File) => void;
  onOpenSettings: () => void;
  onExportPng: () => void;
  onExportPsd: () => void;
  onExportLayers: () => void;
  exportingPsd: boolean;
}

export function TopBar({
  settings,
  hostedSession,
  activeVersion,
  layers,
  panelOpen,
  onTogglePanel,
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
    settings.provider === 'demo' ? 'bg-amber-400/80' : 'bg-emerald-400/80';

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between bg-transparent px-5">
      {/* Left: Brand + Upload */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE629] to-amber-500 text-zinc-950 shadow-sm shadow-[#FFE629]/20">
            <Layers className="h-4 w-4 stroke-[2.3]" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white">
            OpenBananaFlow
          </span>
        </div>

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
          className="flex h-8 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.12] hover:text-white active:scale-95"
        >
          <ImagePlus className="h-3.5 w-3.5 text-[#F2D45C]" />
          <span>Upload</span>
        </button>
      </div>

      {/* Right: Provider Pill + Export + Hosted + Panel Toggle */}
      <div className="flex items-center gap-2">
        {IS_HOSTED_MODE ? (
          <>
            {hostedSession?.authenticated ? (
              <a
                href="/pricing?returnTo=/OpenBananaFlow/"
                className="flex h-8 items-center gap-2 rounded-full bg-white/[0.08] px-3 text-xs font-medium text-zinc-100 transition hover:bg-white/[0.14] active:scale-95"
                title={hostedSession.email ? `Signed in as ${hostedSession.email} — Click to add credits` : 'Hosted Nano Banana 3'}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>Hosted · NB3 · {hostedSession.credits ?? 0} cr</span>
              </a>
            ) : (
              <a
                href="/auth/login?callbackUrl=/OpenBananaFlow/"
                className="flex h-8 items-center gap-1.5 rounded-full bg-[#FFE629] px-3.5 text-xs font-semibold text-zinc-950 transition hover:bg-[#ffed5c] active:scale-95"
                title="Sign in to run hosted Nano Banana 3 edits"
              >
                <span>Sign in to Run AI</span>
              </a>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300 transition hover:bg-white/[0.12] hover:text-white active:scale-95"
              title="Editor Preferences (Resolution & Pixel Lock)"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-8 items-center gap-2 rounded-full bg-white/[0.06] px-3 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.11] active:scale-95"
            title="Configure BYOK API Key (Gemini / APIMart)"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${providerDotColor}`} />
            <span className="max-w-[165px] truncate">{providerLabel}</span>
            <Settings className="h-3.5 w-3.5 text-zinc-400" />
          </button>
        )}

        {/* Export Menu */}
        <div className="relative">
          <button
            type="button"
            disabled={!activeVersion || exportingPsd}
            onClick={() => setExportOpen((v) => !v)}
            className="flex h-8 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.11] active:scale-95 disabled:opacity-40"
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
              <div className="flow-pop absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-white/12 bg-[#1c1c22]/95 p-1.5 shadow-2xl backdrop-blur-xl">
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

        {IS_HOSTED_MODE ? (
          <a
            href="/"
            className="hidden h-8 items-center gap-1 rounded-full bg-white/[0.05] px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.1] hover:text-white active:scale-95 md:flex"
            title="Back to Awesome Nano Banana 3"
          >
            <span>Home</span>
          </a>
        ) : (
          <a
            href="https://awesomenanobanana3.com/OpenBananaFlow/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-8 items-center gap-1 rounded-full bg-white/[0.05] px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.1] hover:text-white active:scale-95 md:flex"
            title="No API Key? Try Hosted Nano Banana 3 Studio"
          >
            <span>Hosted</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}

        <button
          type="button"
          onClick={onTogglePanel}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition active:scale-95 ${
            panelOpen
              ? 'bg-white/[0.14] text-white'
              : 'bg-white/[0.05] text-zinc-400 hover:bg-white/[0.1] hover:text-white'
          }`}
          title="Toggle Studio Panel (Tab)"
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
