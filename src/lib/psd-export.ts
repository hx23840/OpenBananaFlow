import { writePsd, type Layer } from 'ag-psd';
import type { ExtractedLayer, HistoryVersion } from '../types/editor';
import { loadImage, renderTransformedLayerCanvas } from './canvas-utils';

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
  layers: ExtractedLayer[],
  options?: { baseVisible?: boolean }
): Promise<void> {
  const baseCanvas = await dataUrlToCanvas(
    version.dataUrl,
    version.width,
    version.height
  );

  const children: Layer[] = [
    {
      name: `Background — ${version.actionLabel}`,
      canvas: baseCanvas,
      hidden: options?.baseVisible === false,
    },
  ];

  // Export all layers in bottom-to-top Z-order, preserving Photoshop opacity, blendMode, and hidden eye state
  for (const layer of layers) {
    const layerCanvas = await renderTransformedLayerCanvas(
      layer.dataUrl,
      version.width,
      version.height,
      {
        offsetX: layer.offsetX,
        offsetY: layer.offsetY,
        scale: layer.scale,
      }
    );
    children.push({
      name: layer.label,
      canvas: layerCanvas,
      opacity: layer.opacity ?? 1,
      blendMode: layer.blendMode ?? 'normal',
      hidden: !layer.visible,
    });
  }

  const buffer = writePsd(
    {
      width: version.width,
      height: version.height,
      children,
    },
    {
      trimImageData: true,
      compress: true,
    }
  );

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
