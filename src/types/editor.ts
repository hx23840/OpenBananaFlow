export type ProviderId = 'demo' | 'gemini' | 'apimart';

export type SupportedAspectRatio = '1:1' | '3:4' | '4:5' | '3:2' | '16:9' | '21:9';

export interface ProviderSettings {
  provider: ProviderId;
  geminiApiKey: string;
  geminiBaseUrl: string;
  geminiImageModel: string;
  geminiVisionModel: string;
  apimartApiKey: string;
  apimartBaseUrl: string;
  apimartModel: string;
  imageSize: '1K' | '2K' | '4K';
  strictPixelLock: boolean;
}

/** Normalized [ymin, xmin, ymax, xmax] in 0..1000 coordinate space */
export type NormalizedBox = [number, number, number, number];

export interface DetectedObject {
  id: string;
  label: string;
  box: NormalizedBox;
  source: 'ai' | 'manual' | 'demo';
}

export interface ExtractedLayer {
  id: string;
  parentVersionId: string;
  label: string;
  dataUrl: string;
  box?: NormalizedBox;
  createdAt: number;
  visible: boolean;
}

export interface HistoryVersion {
  id: string;
  dataUrl: string;
  width: number;
  height: number;
  actionLabel: string;
  prompt?: string;
  hexColor?: string;
  objects: DetectedObject[];
  createdAt: number;
}

export type CanvasMode = 'select' | 'box' | 'brush';
export type FloatingTool = null | 'edit' | 'layer' | 'color';

export type FlowActionKind =
  | 'edit'
  | 'recolor'
  | 'extract'
  | 'remove_bg'
  | 'erase'
  | 'split_layers';

export interface WorkspaceSnapshot {
  versions: HistoryVersion[];
  layers: ExtractedLayer[];
  activeVersionId: string;
}
