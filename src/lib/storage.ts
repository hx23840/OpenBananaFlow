import type { ProviderSettings, WorkspaceSnapshot } from '../types/editor';

const SETTINGS_KEY = 'openbananaflow.settings.v1';
const DB_NAME = 'openbananaflow-db';
const STORE_NAME = 'workspace';
const WORKSPACE_KEY = 'active-project';

export const IS_HOSTED_MODE = import.meta.env.VITE_HOSTED_MODE === 'true';

export const DEFAULT_SETTINGS: ProviderSettings = {
  provider: 'demo',
  geminiApiKey: '',
  geminiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  geminiImageModel: 'gemini-nano-banana-3',
  geminiVisionModel: 'gemini-2.5-flash',
  apimartApiKey: '',
  apimartBaseUrl: 'https://api.apimart.ai/v1',
  apimartModel: 'gemini-nano-banana-3',
  imageSize: '2K',
  strictPixelLock: false,
};

export const HOSTED_SETTINGS: ProviderSettings = {
  ...DEFAULT_SETTINGS,
  provider: 'gemini',
  geminiApiKey: 'hosted-proxy',
  geminiBaseUrl: '/api/openbananaflow/gemini',
  geminiImageModel: 'gemini-nano-banana-3',
  geminiVisionModel: 'gemini-2.5-flash',
};

export function loadSettings(): ProviderSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return IS_HOSTED_MODE ? { ...HOSTED_SETTINGS } : { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ProviderSettings>;
    if (IS_HOSTED_MODE) {
      return {
        ...HOSTED_SETTINGS,
        imageSize: parsed.imageSize ?? HOSTED_SETTINGS.imageSize,
        strictPixelLock: parsed.strictPixelLock ?? HOSTED_SETTINGS.strictPixelLock,
      };
    }
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return IS_HOSTED_MODE ? { ...HOSTED_SETTINGS } : { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: ProviderSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadWorkspace(): Promise<WorkspaceSnapshot | null> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(WORKSPACE_KEY);
      req.onsuccess = () => resolve((req.result as WorkspaceSnapshot) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveWorkspace(snapshot: WorkspaceSnapshot): Promise<void> {
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot, WORKSPACE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Fallback gracefully to in-memory state
  }
}

export async function clearWorkspace(): Promise<void> {
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(WORKSPACE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}
