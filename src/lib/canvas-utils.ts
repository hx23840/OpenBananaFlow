import type { LayerBlendMode, NormalizedBox, SupportedAspectRatio } from '../types/editor';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}

export async function fileToCompressedDataUrl(
  file: File,
  maxDim = 2048
): Promise<{ dataUrl: string; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(img, 0, 0, width, height);
    const isPng = file.type === 'image/png';
    const dataUrl = canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.92);
    return { dataUrl, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const ASPECT_RATIO_VALUES: Array<{ ratio: SupportedAspectRatio; value: number }> = [
  { ratio: '1:1', value: 1 },
  { ratio: '2:3', value: 2 / 3 },
  { ratio: '3:2', value: 3 / 2 },
  { ratio: '3:4', value: 3 / 4 },
  { ratio: '4:3', value: 4 / 3 },
  { ratio: '4:5', value: 4 / 5 },
  { ratio: '5:4', value: 5 / 4 },
  { ratio: '9:16', value: 9 / 16 },
  { ratio: '16:9', value: 16 / 9 },
  { ratio: '21:9', value: 21 / 9 },
];

export function inferAspectRatio(width: number, height: number): SupportedAspectRatio {
  if (!width || !height) return '16:9';
  const target = width / height;
  let best = ASPECT_RATIO_VALUES[0];
  let minDiff = Math.abs(target - best.value);
  for (const candidate of ASPECT_RATIO_VALUES) {
    const diff = Math.abs(target - candidate.value);
    if (diff < minDiff) {
      minDiff = diff;
      best = candidate;
    }
  }
  return best.ratio;
}

export function extractAmbientColor(img: HTMLImageElement): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'rgb(76, 28, 32)';
    ctx.drawImage(img, 0, 0, 24, 24);
    const { data } = ctx.getImageData(0, 0, 24, 24);
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    if (!count) return 'rgb(76, 28, 32)';
    const ar = Math.round((r / count) * 0.45);
    const ag = Math.round((g / count) * 0.45);
    const ab = Math.round((b / count) * 0.45);
    return `rgb(${Math.max(18, Math.min(115, ar))}, ${Math.max(16, Math.min(95, ag))}, ${Math.max(20, Math.min(115, ab))})`;
  } catch {
    return 'rgb(76, 28, 32)';
  }
}

export function boxToPixels(box: NormalizedBox, width: number, height: number) {
  const [ymin, xmin, ymax, xmax] = box;
  const x = Math.round((xmin / 1000) * width);
  const y = Math.round((ymin / 1000) * height);
  const w = Math.max(4, Math.round(((xmax - xmin) / 1000) * width));
  const h = Math.max(4, Math.round(((ymax - ymin) / 1000) * height));
  return { x, y, w, h };
}

export async function renderSelectionGuideImage(
  baseDataUrl: string,
  box: NormalizedBox | null,
  brushMaskDataUrl: string | null
): Promise<string> {
  const img = await loadImage(baseDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;

  ctx.drawImage(img, 0, 0);

  if (brushMaskDataUrl) {
    const maskImg = await loadImage(brushMaskDataUrl);
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.drawImage(maskImg, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  } else if (box) {
    const { x, y, w, h } = boxToPixels(box, canvas.width, canvas.height);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 46, 99, 0.22)';
    ctx.strokeStyle = '#FF2E63';
    ctx.lineWidth = Math.max(3, Math.round(Math.min(canvas.width, canvas.height) * 0.005));
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  return canvas.toDataURL('image/jpeg', 0.9);
}

export async function renderMultiBoxGuideImage(
  baseDataUrl: string,
  boxes: NormalizedBox[]
): Promise<string> {
  const img = await loadImage(baseDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;
  ctx.drawImage(img, 0, 0);
  const lw = Math.max(3, Math.round(Math.min(canvas.width, canvas.height) * 0.005));
  ctx.save();
  ctx.fillStyle = 'rgba(255, 46, 99, 0.22)';
  ctx.strokeStyle = '#FF2E63';
  ctx.lineWidth = lw;
  for (const box of boxes) {
    const { x, y, w, h } = boxToPixels(box, canvas.width, canvas.height);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  }
  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.9);
}

export async function renderPointGuideImage(
  baseDataUrl: string,
  nx: number,
  ny: number
): Promise<string> {
  const img = await loadImage(baseDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;
  ctx.drawImage(img, 0, 0);

  const cx = (nx / 1000) * canvas.width;
  const cy = (ny / 1000) * canvas.height;
  const r = Math.max(12, Math.round(Math.min(canvas.width, canvas.height) * 0.02));
  const arm = r * 2.1;

  ctx.save();
  ctx.strokeStyle = '#00F0FF';
  ctx.lineWidth = Math.max(3, Math.round(r * 0.2));
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.moveTo(cx - arm, cy);
  ctx.lineTo(cx + arm, cy);
  ctx.moveTo(cx, cy - arm);
  ctx.lineTo(cx, cy + arm);
  ctx.stroke();

  ctx.fillStyle = '#FF2E63';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(4, Math.round(r * 0.28)), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.92);
}

async function drawObjectMaskOnCanvas(
  maskCtx: CanvasRenderingContext2D,
  objectMaskDataUrl: string,
  box: NormalizedBox,
  width: number,
  height: number
): Promise<boolean> {
  try {
    const maskImg = await loadImage(objectMaskDataUrl);
    const { x, y, w, h } = boxToPixels(box, width, height);
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tCtx = tmp.getContext('2d');
    if (!tCtx) return false;
    tCtx.drawImage(maskImg, 0, 0, w, h);
    const imgData = tCtx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      const on = lum >= 128 ? 255 : 0;
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = on;
    }
    tCtx.putImageData(imgData, 0, 0);
    maskCtx.drawImage(tmp, x, y, w, h);
    return true;
  } catch {
    return false;
  }
}

export async function buildSegmentationOverlay(
  rawMaskDataUrl: string
): Promise<string | null> {
  try {
    const img = await loadImage(rawMaskDataUrl);
    const w = Math.max(1, img.naturalWidth);
    const h = Math.max(1, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const src = ctx.getImageData(0, 0, w, h);
    const d = src.data;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      const lum = (d[idx] + d[idx + 1] + d[idx + 2]) / 3;
      mask[i] = lum >= 128 ? 1 : 0;
    }

    const out = ctx.createImageData(w, h);
    const o = out.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pos = y * w + x;
        const idx = pos * 4;
        if (!mask[pos]) {
          o[idx + 3] = 0;
          continue;
        }
        const isEdge =
          x === 0 ||
          y === 0 ||
          x === w - 1 ||
          y === h - 1 ||
          !mask[pos - 1] ||
          !mask[pos + 1] ||
          !mask[pos - w] ||
          !mask[pos + w];
        o[idx] = 255;
        o[idx + 1] = 255;
        o[idx + 2] = 255;
        o[idx + 3] = isEdge ? 242 : 56;
      }
    }
    ctx.putImageData(out, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function normalizeLayerToCanvas(
  layerDataUrl: string,
  targetWidth: number,
  targetHeight: number,
  options?: { cleanEdgeFringe?: boolean }
): Promise<{ dataUrl: string; hasTransparency: boolean }> {
  const img = await loadImage(layerDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: layerDataUrl, hasTransparency: false };

  ctx.clearRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const d = imgData.data;
  let hasTransparency = false;

  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 250) {
      hasTransparency = true;
      break;
    }
  }

  if (options?.cleanEdgeFringe && hasTransparency) {
    const w = targetWidth;
    const h = targetHeight;
    // Copy original RGB/alpha for neighbor lookup
    const orig = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const a = orig[idx + 3];
        if (a < 10) {
          d[idx + 3] = 0;
          continue;
        }
        if (a < 210) {
          let rSum = 0;
          let gSum = 0;
          let bSum = 0;
          let count = 0;
          for (let dy = -2; dy <= 2; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= h) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              if (nx < 0 || nx >= w) continue;
              const nIdx = (ny * w + nx) * 4;
              if (orig[nIdx + 3] >= 220) {
                rSum += orig[nIdx];
                gSum += orig[nIdx + 1];
                bSum += orig[nIdx + 2];
                count++;
              }
            }
          }
          if (count > 0) {
            const nr = rSum / count;
            const ng = gSum / count;
            const nb = bSum / count;
            const blend = 0.72;
            d[idx] = Math.round(orig[idx] * (1 - blend) + nr * blend);
            d[idx + 1] = Math.round(orig[idx + 1] * (1 - blend) + ng * blend);
            d[idx + 2] = Math.round(orig[idx + 2] * (1 - blend) + nb * blend);
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    hasTransparency,
  };
}

function toCanvasCompositeOp(mode?: LayerBlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'soft light':
      return 'soft-light';
    case 'darken':
      return 'darken';
    case 'lighten':
      return 'lighten';
    default:
      return 'source-over';
  }
}

export async function renderTransformedLayerCanvas(
  dataUrl: string,
  width: number,
  height: number,
  transform?: { offsetX?: number; offsetY?: number; scale?: number }
): Promise<HTMLCanvasElement> {
  const img = await loadImage(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const dx = ((transform?.offsetX ?? 0) / 100) * width;
  const dy = ((transform?.offsetY ?? 0) / 100) * height;
  const scale = transform?.scale ?? 1;

  ctx.save();
  ctx.translate(width / 2 + dx, height / 2 + dy);
  ctx.scale(scale, scale);
  ctx.drawImage(img, -width / 2, -height / 2, width, height);
  ctx.restore();
  return canvas;
}

export async function compositeVersionWithLayers(
  baseDataUrl: string,
  visibleLayers: Array<{
    dataUrl: string;
    opacity?: number;
    blendMode?: LayerBlendMode;
    offsetX?: number;
    offsetY?: number;
    scale?: number;
  }>,
  width: number,
  height: number,
  baseVisible = true
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;

  if (baseVisible) {
    const baseImg = await loadImage(baseDataUrl);
    ctx.drawImage(baseImg, 0, 0, width, height);
  }
  for (const layer of visibleLayers) {
    try {
      const layerCanvas = await renderTransformedLayerCanvas(
        layer.dataUrl,
        width,
        height,
        layer
      );
      ctx.save();
      ctx.globalAlpha = layer.opacity ?? 1;
      ctx.globalCompositeOperation = toCanvasCompositeOp(layer.blendMode);
      ctx.drawImage(layerCanvas, 0, 0, width, height);
      ctx.restore();
    } catch {
      // Skip unreadable layer
    }
  }
  return canvas.toDataURL('image/png');
}

export async function compositeWithPixelLock(
  originalDataUrl: string,
  editedDataUrl: string,
  box: NormalizedBox | null,
  brushMaskDataUrl: string | null,
  featherPx = 12,
  objectMaskDataUrl?: string | null
): Promise<string> {
  if (!box && !brushMaskDataUrl) return editedDataUrl;

  const [origImg, editImg] = await Promise.all([
    loadImage(originalDataUrl),
    loadImage(editedDataUrl),
  ]);

  const width = origImg.naturalWidth;
  const height = origImg.naturalHeight;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return editedDataUrl;

  outCtx.drawImage(origImg, 0, 0, width, height);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return editedDataUrl;

  maskCtx.filter = `blur(${featherPx}px)`;
  if (brushMaskDataUrl) {
    const brushImg = await loadImage(brushMaskDataUrl);
    maskCtx.drawImage(brushImg, 0, 0, width, height);
  } else if (box && objectMaskDataUrl) {
    const drawn = await drawObjectMaskOnCanvas(maskCtx, objectMaskDataUrl, box, width, height);
    if (!drawn) {
      const { x, y, w, h } = boxToPixels(box, width, height);
      maskCtx.fillStyle = '#ffffff';
      maskCtx.beginPath();
      maskCtx.roundRect(x, y, w, h, Math.min(20, w * 0.12, h * 0.12));
      maskCtx.fill();
    }
  } else if (box) {
    const { x, y, w, h } = boxToPixels(box, width, height);
    maskCtx.fillStyle = '#ffffff';
    maskCtx.beginPath();
    maskCtx.roundRect(x, y, w, h, Math.min(20, w * 0.12, h * 0.12));
    maskCtx.fill();
  }

  const patchCanvas = document.createElement('canvas');
  patchCanvas.width = width;
  patchCanvas.height = height;
  const patchCtx = patchCanvas.getContext('2d');
  if (!patchCtx) return editedDataUrl;

  patchCtx.drawImage(editImg, 0, 0, width, height);
  patchCtx.globalCompositeOperation = 'destination-in';
  patchCtx.drawImage(maskCanvas, 0, 0);

  outCtx.drawImage(patchCanvas, 0, 0);
  return outCanvas.toDataURL('image/png');
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 16, g: 185, b: 129 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const { r: r255, g: g255, b: b255 } = hexToRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r1)}${toHex(g1)}${toHex(b1)}`;
}

export function createPolygonMaskDataUrl(
  box: NormalizedBox,
  points: Array<[number, number]>,
  width = 256,
  height = 256,
  featherPx = 2
): { rawMaskDataUrl: string; overlayDataUrl: string } {
  const [ymin, xmin, ymax, xmax] = box;
  const bw = Math.max(1, xmax - xmin);
  const bh = Math.max(1, ymax - ymin);

  // 1. Grayscale raw mask (white = inside, black = outside)
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = width;
  rawCanvas.height = height;
  const rCtx = rawCanvas.getContext('2d');
  if (rCtx) {
    rCtx.fillStyle = '#000000';
    rCtx.fillRect(0, 0, width, height);
    rCtx.save();
    if (featherPx > 0) rCtx.filter = `blur(${featherPx}px)`;
    rCtx.fillStyle = '#ffffff';
    rCtx.beginPath();
    points.forEach(([py, px], idx) => {
      const x = ((px - xmin) / bw) * width;
      const y = ((py - ymin) / bh) * height;
      if (idx === 0) rCtx.moveTo(x, y);
      else rCtx.lineTo(x, y);
    });
    rCtx.closePath();
    rCtx.fill();
    rCtx.restore();
  }

  // 2. Translucent frosted hover/selection silhouette overlay
  const ovCanvas = document.createElement('canvas');
  ovCanvas.width = width;
  ovCanvas.height = height;
  const oCtx = ovCanvas.getContext('2d');
  if (oCtx) {
    oCtx.beginPath();
    points.forEach(([py, px], idx) => {
      const x = ((px - xmin) / bw) * width;
      const y = ((py - ymin) / bh) * height;
      if (idx === 0) oCtx.moveTo(x, y);
      else oCtx.lineTo(x, y);
    });
    oCtx.closePath();
    oCtx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    oCtx.fill();
    oCtx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    oCtx.lineWidth = 2.5;
    oCtx.stroke();
  }

  return {
    rawMaskDataUrl: rawCanvas.toDataURL('image/png'),
    overlayDataUrl: ovCanvas.toDataURL('image/png'),
  };
}

export function createEllipseMaskDataUrl(
  width = 192,
  height = 192,
  rxRatio = 0.44,
  ryRatio = 0.44,
  featherPx = 2
): { rawMaskDataUrl: string; overlayDataUrl: string } {
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = width;
  rawCanvas.height = height;
  const rCtx = rawCanvas.getContext('2d');
  if (rCtx) {
    rCtx.fillStyle = '#000000';
    rCtx.fillRect(0, 0, width, height);
    rCtx.save();
    if (featherPx > 0) rCtx.filter = `blur(${featherPx}px)`;
    rCtx.fillStyle = '#ffffff';
    rCtx.beginPath();
    rCtx.ellipse(width / 2, height / 2, width * rxRatio, height * ryRatio, 0, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  const ovCanvas = document.createElement('canvas');
  ovCanvas.width = width;
  ovCanvas.height = height;
  const oCtx = ovCanvas.getContext('2d');
  if (oCtx) {
    oCtx.beginPath();
    oCtx.ellipse(width / 2, height / 2, width * rxRatio, height * ryRatio, 0, 0, Math.PI * 2);
    oCtx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    oCtx.fill();
    oCtx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    oCtx.lineWidth = 2.5;
    oCtx.stroke();
  }

  return {
    rawMaskDataUrl: rawCanvas.toDataURL('image/png'),
    overlayDataUrl: ovCanvas.toDataURL('image/png'),
  };
}

function rgbToHsl(r255: number, g255: number, b255: number): [number, number, number] {
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export async function demoRecolorRegion(
  baseDataUrl: string,
  box: NormalizedBox | null,
  brushMaskDataUrl: string | null,
  hex: string,
  objectMaskDataUrl?: string | null
): Promise<string> {
  const img = await loadImage(baseDataUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;
  ctx.drawImage(img, 0, 0);

  // Build region alpha mask
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return baseDataUrl;

  if (brushMaskDataUrl) {
    const brushImg = await loadImage(brushMaskDataUrl);
    maskCtx.filter = 'blur(6px)';
    maskCtx.drawImage(brushImg, 0, 0, width, height);
  } else if (box && objectMaskDataUrl) {
    maskCtx.filter = 'blur(2px)';
    const drawn = await drawObjectMaskOnCanvas(maskCtx, objectMaskDataUrl, box, width, height);
    if (!drawn) {
      const { x, y, w, h } = boxToPixels(box, width, height);
      maskCtx.fillStyle = '#ffffff';
      maskCtx.beginPath();
      maskCtx.roundRect(x, y, w, h, Math.min(24, w * 0.14, h * 0.14));
      maskCtx.fill();
    }
  } else if (box) {
    const { x, y, w, h } = boxToPixels(box, width, height);
    maskCtx.filter = 'blur(8px)';
    maskCtx.fillStyle = '#ffffff';
    maskCtx.beginPath();
    maskCtx.roundRect(x, y, w, h, Math.min(24, w * 0.14, h * 0.14));
    maskCtx.fill();
  } else {
    maskCtx.fillStyle = '#ffffff';
    maskCtx.fillRect(0, 0, width, height);
  }

  const { r: tr, g: tg, b: tb } = hexToRgb(hex);
  const [th, ts, tl] = rgbToHsl(tr, tg, tb);

  const imgData = ctx.getImageData(0, 0, width, height);
  const maskData = maskCtx.getImageData(0, 0, width, height).data;
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const m = maskData[i + 3] / 255;
    if (m <= 0.01) continue;

    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const [, s, l] = rgbToHsl(r, g, b);

    // Preserve white polka dots, bright highlights & neutral skin/details when recoloring colored fabric
    const satWeight = smoothstep(0.16, 0.36, s);
    const notWhite = 1 - smoothstep(0.76, 0.93, l);
    const notBlack = smoothstep(0.06, 0.18, l);
    const weight = m * satWeight * notWhite * notBlack;
    if (weight <= 0.01) continue;

    const outL = Math.max(0.04, Math.min(0.94, l * 0.88 + tl * 0.12));
    const outS = Math.min(0.88, ts * (0.72 + 0.36 * s));
    const [nr, ng, nb] = hslToRgb(th, outS, outL);

    d[i] = Math.round(r * (1 - weight) + nr * weight);
    d[i + 1] = Math.round(g * (1 - weight) + ng * weight);
    d[i + 2] = Math.round(b * (1 - weight) + nb * weight);
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function demoAddTypographyOverlay(
  baseDataUrl: string,
  box: NormalizedBox | null,
  userPrompt: string
): Promise<string> {
  const img = await loadImage(baseDataUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;
  ctx.drawImage(img, 0, 0);

  const targetBox: NormalizedBox = box ?? [55, 55, 225, 540];
  const { x, y, w, h } = boxToPixels(targetBox, width, height);

  // Extract headline & subtitle from prompt cleanly
  const cleaned = userPrompt
    .replace(/^(add|insert|put|create|添加|加上)\s*(editorial\s*)?(text|title|headline|typography|caption|intro|文字|文本|标题|介绍|文案)?\s*[:：-]?\s*/i, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();
  const parts = cleaned
    .split(/\s*[·•|/—\n]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  const headline = (parts[0] || "ATELIER '26").slice(0, 26);
  const subtitle = (parts[1] || 'HANDCRAFTED STUDIO COLLECTION').slice(0, 38).toUpperCase();

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // Soft studio shadow for effortless legibility
  ctx.shadowColor = 'rgba(12, 8, 6, 0.65)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 3;

  const titleSize = Math.max(24, Math.min(54, Math.round(w * 0.135)));
  ctx.font = `600 ${titleSize}px Georgia, "Times New Roman", serif`;
  ctx.fillStyle = '#FFFBF4';
  ctx.fillText(headline, x + 6, y + Math.max(6, h * 0.08), w - 12);

  // Warm gold hairline rule
  const ruleY = y + Math.max(6, h * 0.08) + titleSize + Math.round(titleSize * 0.24);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(242, 212, 92, 0.85)';
  ctx.fillRect(x + 6, ruleY, Math.min(56, w * 0.2), 2);

  // Tracked uppercase subtitle
  const subSize = Math.max(11, Math.min(16, Math.round(titleSize * 0.3)));
  ctx.shadowColor = 'rgba(12, 8, 6, 0.65)';
  ctx.shadowBlur = 10;
  ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
  ctx.fillStyle = 'rgba(255, 248, 238, 0.88)';
  ctx.fillText(subtitle, x + 6, ruleY + 12, w - 12);
  ctx.restore();

  return canvas.toDataURL('image/png');
}

export async function demoReplacePropRegion(
  baseDataUrl: string,
  replacementFullImageUrl: string,
  box: NormalizedBox
): Promise<string> {
  const [baseImg, repImg] = await Promise.all([
    loadImage(baseDataUrl),
    loadImage(replacementFullImageUrl),
  ]);
  const width = baseImg.naturalWidth;
  const height = baseImg.naturalHeight;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return baseDataUrl;
  outCtx.drawImage(baseImg, 0, 0, width, height);

  const paddedBox: NormalizedBox = [
    Math.max(0, box[0] - 28),
    Math.max(0, box[1] - 28),
    Math.min(1000, box[2] + 10),
    Math.min(1000, box[3] + 28),
  ];
  const { x, y, w, h } = boxToPixels(paddedBox, width, height);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) return baseDataUrl;
  mCtx.filter = 'blur(14px)';
  mCtx.fillStyle = '#ffffff';
  mCtx.beginPath();
  mCtx.ellipse(x + w / 2, y + h / 2, w * 0.5, h * 0.52, 0, 0, Math.PI * 2);
  mCtx.fill();

  const patchCanvas = document.createElement('canvas');
  patchCanvas.width = width;
  patchCanvas.height = height;
  const pCtx = patchCanvas.getContext('2d');
  if (!pCtx) return baseDataUrl;
  pCtx.drawImage(repImg, 0, 0, width, height);
  pCtx.globalCompositeOperation = 'destination-in';
  pCtx.drawImage(maskCanvas, 0, 0);

  outCtx.drawImage(patchCanvas, 0, 0);
  return outCanvas.toDataURL('image/png');
}

export async function demoExtractRegion(
  baseDataUrl: string,
  box: NormalizedBox | null,
  brushMaskDataUrl: string | null,
  objectMaskDataUrl?: string | null
): Promise<string> {
  const img = await loadImage(baseDataUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;

  ctx.drawImage(img, 0, 0);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return baseDataUrl;

  if (brushMaskDataUrl) {
    const brushImg = await loadImage(brushMaskDataUrl);
    maskCtx.filter = 'blur(4px)';
    maskCtx.drawImage(brushImg, 0, 0, width, height);
  } else if (box && objectMaskDataUrl) {
    maskCtx.filter = 'blur(2px)';
    const drawn = await drawObjectMaskOnCanvas(maskCtx, objectMaskDataUrl, box, width, height);
    if (!drawn) {
      const { x, y, w, h } = boxToPixels(box, width, height);
      maskCtx.fillStyle = '#ffffff';
      maskCtx.beginPath();
      maskCtx.roundRect(x, y, w, h, Math.min(28, w * 0.16, h * 0.16));
      maskCtx.fill();
    }
  } else if (box) {
    const { x, y, w, h } = boxToPixels(box, width, height);
    maskCtx.fillStyle = '#ffffff';
    maskCtx.beginPath();
    maskCtx.roundRect(x, y, w, h, Math.min(28, w * 0.16, h * 0.16));
    maskCtx.fill();
  } else {
    maskCtx.fillStyle = '#ffffff';
    maskCtx.beginPath();
    maskCtx.roundRect(
      width * 0.12,
      height * 0.1,
      width * 0.76,
      height * 0.8,
      36
    );
    maskCtx.fill();
  }

  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(maskCanvas, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function demoEraseRegion(
  baseDataUrl: string,
  box: NormalizedBox | null,
  brushMaskDataUrl: string | null,
  objectMaskDataUrl?: string | null
): Promise<string> {
  const img = await loadImage(baseDataUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;

  ctx.drawImage(img, 0, 0);

  const blurred = document.createElement('canvas');
  blurred.width = width;
  blurred.height = height;
  const bCtx = blurred.getContext('2d');
  if (!bCtx) return baseDataUrl;
  bCtx.filter = 'blur(34px)';
  bCtx.drawImage(img, 0, 0);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return baseDataUrl;

  if (brushMaskDataUrl) {
    const brushImg = await loadImage(brushMaskDataUrl);
    maskCtx.filter = 'blur(10px)';
    maskCtx.drawImage(brushImg, 0, 0, width, height);
  } else if (box && objectMaskDataUrl) {
    maskCtx.filter = 'blur(8px)';
    const drawn = await drawObjectMaskOnCanvas(maskCtx, objectMaskDataUrl, box, width, height);
    if (!drawn) {
      const { x, y, w, h } = boxToPixels(box, width, height);
      maskCtx.fillStyle = '#ffffff';
      maskCtx.beginPath();
      maskCtx.roundRect(x, y, w, h, 20);
      maskCtx.fill();
    }
  } else if (box) {
    const { x, y, w, h } = boxToPixels(box, width, height);
    maskCtx.filter = 'blur(10px)';
    maskCtx.fillStyle = '#ffffff';
    maskCtx.beginPath();
    maskCtx.roundRect(x, y, w, h, 20);
    maskCtx.fill();
  }

  bCtx.globalCompositeOperation = 'destination-in';
  bCtx.filter = 'none';
  bCtx.drawImage(maskCanvas, 0, 0);

  ctx.drawImage(blurred, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function getOpaqueBoundingBox(
  dataUrl: string
): Promise<NormalizedBox | null> {
  try {
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = data[(y * w + x) * 4 + 3];
        if (a >= 40) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    return [
      Math.round((minY / h) * 1000),
      Math.round((minX / w) * 1000),
      Math.round(((maxY + 1) / h) * 1000),
      Math.round(((maxX + 1) / w) * 1000),
    ];
  } catch {
    return null;
  }
}

export async function renderLayerPreviewForNaming(
  dataUrl: string,
  maxDim = 384
): Promise<string> {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.fillStyle = '#3a3a42';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.85);
}
