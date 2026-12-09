import { writePsd } from 'ag-psd';
import type { ExtractedLayer, HistoryVersion } from '../types/editor';
import { loadImage } from './canvas-utils';

async function dataUrlToCanvas(
  dataUrl: string,
  width: number,
  height: number
): Promise<HTMLCanvasElement> {
  const img = await loadImage(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0, width, height);
  }
  return canvas;
}

export async function exportMultiLayerPsd(
  version: HistoryVersion,
  layers: ExtractedLayer[]
): Promise<void> {
  const baseCanvas = await dataUrlToCanvas(
    version.dataUrl,
    version.width,
    version.height
  );

  const visibleLayers = layers.filter((l) => l.visible);
  const children: Array<{
    name: string;
    canvas: HTMLCanvasElement;
    opacity?: number;
  }> = [
    {
      name: `Base — ${version.actionLabel}`,
      canvas: baseCanvas,
    },
  ];

  for (const layer of visibleLayers) {
    const layerCanvas = await dataUrlToCanvas(
      layer.dataUrl,
      version.width,
      version.height
    );
    children.push({
      name: `Layer — ${layer.label}`,
      canvas: layerCanvas,
    });
  }

  const buffer = writePsd({
    width: version.width,
    height: version.height,
    children,
  });

  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `openbananaflow-${Date.now()}.psd`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
