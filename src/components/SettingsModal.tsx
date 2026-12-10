import { useState } from 'react';
import { ExternalLink, Eye, EyeOff, KeyRound, ShieldCheck, X } from 'lucide-react';
import { IS_HOSTED_MODE } from '../lib/storage';
import type { ProviderId, ProviderSettings } from '../types/editor';

interface SettingsModalProps {
  settings: ProviderSettings;
  onSave: (next: ProviderSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [draft, setDraft] = useState<ProviderSettings>({ ...settings });
  const [showKey, setShowKey] = useState(false);

  const setProvider = (provider: ProviderId) => {
    setDraft((prev) => ({ ...prev, provider }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#18181e] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4.5 w-4.5 text-[#FFE629]" />
            <h2 className="text-base font-semibold text-white">
              {IS_HOSTED_MODE ? 'Hosted Editor Preferences' : 'BYOK API Settings'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Provider Tabs (hidden in Hosted Mode) */}
        {!IS_HOSTED_MODE && (
        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-black/35 p-1">
          {(
            [
              { id: 'gemini', label: 'Gemini NB3' },
              { id: 'apimart', label: 'APIMart / OpenAI' },
              { id: 'demo', label: 'Demo Mode' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setProvider(tab.id)}
              className={`rounded-lg py-2 text-xs font-medium transition ${
                draft.provider === tab.id
                  ? 'bg-white text-zinc-950 shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        )}

        <div className="mt-4 space-y-3.5 text-xs">
          {IS_HOSTED_MODE && (
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-emerald-100">
              <div className="flex items-center gap-1.5 font-medium">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>Powered by Awesome Nano Banana 3 Hosted Key</span>
              </div>
              <p className="mt-1 text-[11px] text-emerald-200/80">
                No API key required. Object detection is free for signed-in users; Nano Banana 3 edits use your account credits.
              </p>
            </div>
          )}
          {!IS_HOSTED_MODE && draft.provider === 'gemini' && (
            <>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-medium text-zinc-300">
                    Google Gemini API Key
                  </label>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[11px] text-[#FFE629] hover:underline"
                  >
                    <span>Get key at AI Studio</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={draft.geminiApiKey}
                    onChange={(e) =>
                      setDraft({ ...draft, geminiApiKey: e.target.value })
                    }
                    placeholder="AIzaSy..."
                    className="w-full bg-transparent font-mono text-xs text-white placeholder:text-zinc-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="text-zinc-400 hover:text-zinc-200"
                  >
                    {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-zinc-300">
                    Image Model
                  </label>
                  <select
                    value={draft.geminiImageModel}
                    onChange={(e) =>
                      setDraft({ ...draft, geminiImageModel: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#121217] px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="gemini-nano-banana-3">
                      gemini-nano-banana-3 (NB3 · v1beta)
                    </option>
                    <option value="gemini-3.1-flash-image-preview">
                      gemini-3.1-flash-image-preview
                    </option>
                    <option value="gemini-3-pro-image-preview">
                      gemini-3-pro-image-preview
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-zinc-300">
                    Output Resolution
                  </label>
                  <select
                    value={draft.imageSize}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        imageSize: e.target.value as '1K' | '2K' | '4K',
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#121217] px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="1K">1K (Fast)</option>
                    <option value="2K">2K (Balanced)</option>
                    <option value="4K">4K (Ultra Crisp)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-zinc-300">
                    Vision Detection Model
                  </label>
                  <select
                    value={draft.geminiVisionModel}
                    onChange={(e) =>
                      setDraft({ ...draft, geminiVisionModel: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#121217] px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="gemini-2.5-flash">gemini-2.5-flash (Fast Masks)</option>
                    <option value="gemini-2.5-pro">gemini-2.5-pro (High Precision)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-zinc-300">
                    Base URL (Optional Proxy)
                  </label>
                  <input
                    type="text"
                    value={draft.geminiBaseUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, geminiBaseUrl: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 font-mono text-xs text-zinc-200 focus:outline-none"
                  />
                </div>
              </div>

              <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] leading-relaxed text-zinc-400">
                <strong className="text-zinc-200">NB3 v1beta/interactions:</strong> Uses native 4-channel RGBA transparency for cutouts and full-canvas registered multi-layer decomposition for PSD export.
              </p>
            </>
          )}

          {draft.provider === 'apimart' && (
            <>
              <div>
                <label className="mb-1 block font-medium text-zinc-300">
                  APIMart / OpenAI-Compatible API Key
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={draft.apimartApiKey}
                    onChange={(e) =>
                      setDraft({ ...draft, apimartApiKey: e.target.value })
                    }
                    placeholder="sk-..."
                    className="w-full bg-transparent font-mono text-xs text-white placeholder:text-zinc-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="text-zinc-400 hover:text-zinc-200"
                  >
                    {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-zinc-300">
                    Model
                  </label>
                  <select
                    value={draft.apimartModel}
                    onChange={(e) =>
                      setDraft({ ...draft, apimartModel: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#121217] px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="gemini-nano-banana-3">gemini-nano-banana-3</option>
                    <option value="gemini-nano-banana-2.1">gemini-nano-banana-2.1</option>
                    <option value="gpt-image-2.6-sunburst">gpt-image-2.6-sunburst</option>
                    <option value="gpt-image-2.6-flare">gpt-image-2.6-flare</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-zinc-300">
                    Base URL
                  </label>
                  <input
                    type="text"
                    value={draft.apimartBaseUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, apimartBaseUrl: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 font-mono text-xs text-zinc-200 focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          {draft.provider === 'demo' && (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-amber-200">
              <div className="font-semibold">Local Interactive Demo Mode</div>
              <p className="mt-1 leading-relaxed text-amber-200/80">
                Runs instant HTML5 Canvas previews for HEX recoloring, cutout extraction,
                and multi-layer PSD export with zero API key. Switch to{' '}
                <strong>Gemini NB3</strong> or <strong>APIMart</strong> above for real
                photorealistic Nano Banana 3 generation.
              </p>
            </div>
          )}

          {/* Pixel Lock Toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
            <div>
              <div className="font-medium text-zinc-200">
                Strict Pixel-Lock Composite
              </div>
              <div className="text-[11px] text-zinc-400">
                Feathers AI output back strictly inside the selected region to prevent any drift outside.
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.strictPixelLock}
              onChange={(e) =>
                setDraft({ ...draft, strictPixelLock: e.target.checked })
              }
              className="h-4 w-4 accent-[#FFE629]"
            />
          </label>

          {/* Privacy Note */}
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-200/90">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              <strong>100% Local-First BYOK:</strong> Keys are stored exclusively in your
              browser&apos;s <code className="text-emerald-300">localStorage</code> and sent
              directly to your chosen API endpoint.
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <a
            href="https://awesomenanobanana3.com/OpenBananaFlow/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-zinc-400 hover:text-[#FFE629]"
          >
            No API key? Try Hosted Studio ↗
          </a>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="rounded-xl bg-[#FFE629] px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-[#ffec5c]"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
