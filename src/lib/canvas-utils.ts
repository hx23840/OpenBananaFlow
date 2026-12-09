import type { NormalizedBox, SupportedAspectRatio } from '../types/editor';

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
  { ratio: '3:4', value: 3 / 4 },
  { ratio: '4:5', value: 4 / 5 },
  { ratio: '3:2', value: 3 / 2 },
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

export async function compositeWithPixelLock(
  originalDataUrl: string,
  editedDataUrl: string,
  box: NormalizedBox | null,
  brushMaskDataUrl: string | null,
  featherPx = 12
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

export async function demoRecolorRegion(
  baseDataUrl: string,
  box: NormalizedBox | null,
  brushMaskDataUrl: string | null,
  hex: string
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

  const tintCanvas = document.createElement('canvas');
  tintCanvas.width = width;
  tintCanvas.height = height;
  const tintCtx = tintCanvas.getContext('2d');
  if (!tintCtx) return baseDataUrl;

  tintCtx.drawImage(img, 0, 0);
  tintCtx.globalCompositeOperation = 'color';
  tintCtx.fillStyle = hex;
  tintCtx.fillRect(0, 0, width, height);

  tintCtx.globalCompositeOperation = 'multiply';
  tintCtx.globalAlpha = 0.25;
  tintCtx.fillStyle = hex;
  tintCtx.fillRect(0, 0, width, height);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return baseDataUrl;

  if (brushMaskDataUrl) {
    const brushImg = await loadImage(brushMaskDataUrl);
    maskCtx.filter = 'blur(8px)';
    maskCtx.drawImage(brushImg, 0, 0, width, height);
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

  tintCtx.globalCompositeOperation = 'destination-in';
  tintCtx.globalAlpha = 1;
  tintCtx.drawImage(maskCanvas, 0, 0);

  ctx.drawImage(tintCanvas, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function demoExtractRegion(
  baseDataUrl: string,
  box: NormalizedBox | null,
  brushMaskDataUrl: string | null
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
  brushMaskDataUrl: string | null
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
