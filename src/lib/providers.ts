import type {
  DetectedObject,
  FlowActionKind,
  NormalizedBox,
  ProviderSettings,
} from '../types/editor';
import {
  compositeWithPixelLock,
  demoEraseRegion,
  demoExtractRegion,
  demoRecolorRegion,
  inferAspectRatio,
  renderSelectionGuideImage,
} from './canvas-utils';

function parseInlineImage(input: string): { mimeType: string; data: string } {
  const match = input.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: input };
}

function extractImageUrl(obj: unknown): string | null {
  if (!obj) return null;
  if (typeof obj === 'string') {
    if (/^https?:\/\//i.test(obj) || obj.startsWith('data:image/')) {
      return obj;
    }
    return null;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = extractImageUrl(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof obj === 'object') {
    const rec = obj as Record<string, unknown>;
    if (typeof rec.b64_json === 'string' && rec.b64_json.length > 100) {
      return `data:image/png;base64,${rec.b64_json}`;
    }
    for (const key of ['url', 'image_url', 'images', 'result', 'data', 'output']) {
      if (rec[key] !== undefined) {
        const found = extractImageUrl(rec[key]);
        if (found) return found;
      }
    }
    for (const val of Object.values(rec)) {
      const found = extractImageUrl(val);
      if (found) return found;
    }
  }
  return null;
}

function clampCoord(n: number): number {
  return Math.max(0, Math.min(1000, Math.round(n)));
}

export async function detectObjects(
  imageDataUrl: string,
  settings: ProviderSettings
): Promise<{ objects: DetectedObject[]; note?: string }> {
  const geminiKey = settings.geminiApiKey.trim();
  if (!geminiKey) {
    return {
      objects: [
        { id: `auto-${Date.now()}-1`, label: 'Left Subject', box: [180, 60, 820, 340], source: 'demo' },
        { id: `auto-${Date.now()}-2`, label: 'Center Subject', box: [150, 355, 850, 645], source: 'demo' },
        { id: `auto-${Date.now()}-3`, label: 'Right Subject', box: [180, 660, 820, 940], source: 'demo' },
      ],
      note: 'Add a Gemini API key in Settings for AI semantic object detection, or use Box / Brush tools.',
    };
  }

  const baseUrl = (
    settings.geminiBaseUrl || 'https://generativelanguage.googleapis.com/v1beta'
  ).replace(/\/$/, '');
  const model = settings.geminiVisionModel || 'gemini-2.5-flash';

  const res = await fetch(
    `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: parseInlineImage(imageDataUrl) },
              {
                text:
                  'Detect up to 12 prominent clickable visual elements in this image (garments like Top/Jacket/Jeans, products, people, mugs, bags, headline text blocks). Return ONLY a JSON array of objects with exact keys "label" (1-2 concise English words) and "box_2d" ([ymin, xmin, ymax, xmax] integers in 0..1000 normalized coordinates).',
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = (await res.text()).slice(0, 220);
    throw new Error(`Object detection failed (HTTP ${res.status}): ${errText}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]';
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Could not parse object bounding boxes from Gemini Vision.');
  }

  if (!Array.isArray(parsed)) return { objects: [] };

  const objects: DetectedObject[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i] as Record<string, unknown>;
    const box = item.box_2d ?? item.box;
    if (!Array.isArray(box) || box.length !== 4) continue;
    const [rawYmin, rawXmin, rawYmax, rawXmax] = box.map(Number);
    if ([rawYmin, rawXmin, rawYmax, rawXmax].some((n) => Number.isNaN(n))) continue;
    const ymin = clampCoord(Math.min(rawYmin, rawYmax));
    const ymax = clampCoord(Math.max(rawYmin, rawYmax));
    const xmin = clampCoord(Math.min(rawXmin, rawXmax));
    const xmax = clampCoord(Math.max(rawXmin, rawXmax));
    if (ymax - ymin < 25 || xmax - xmin < 25) continue;
    const label =
      typeof item.label === 'string' && item.label.trim()
        ? item.label.trim().slice(0, 28)
        : `Object ${i + 1}`;
    objects.push({
      id: `ai-${Date.now()}-${i}`,
      label,
      box: [ymin, xmin, ymax, xmax],
      source: 'ai',
    });
  }

  // Sort smallest-area-first so smaller inner objects (e.g. Top) are hoverable over larger frames
  objects.sort((a, b) => {
    const areaA = (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]);
    const areaB = (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]);
    return areaA - areaB;
  });

  return { objects };
}

async function callGeminiImageApi(params: {
  settings: ProviderSettings;
  images: string[];
  prompt: string;
  aspectRatio: string;
  transparent: boolean;
}): Promise<string> {
  const apiKey = params.settings.geminiApiKey.trim();
  if (!apiKey) {
    throw new Error('Missing Gemini API Key. Open Settings to add your key.');
  }
  const baseUrl = (
    params.settings.geminiBaseUrl ||
    'https://generativelanguage.googleapis.com/v1beta'
  ).replace(/\/$/, '');
  const model = params.settings.geminiImageModel || 'gemini-nano-banana-3';

  const parts: Array<Record<string, unknown>> = params.images.map((img) => ({
    inlineData: parseInlineImage(img),
  }));
  parts.push({ text: params.prompt });

  const imageConfig: Record<string, string> = {
    aspectRatio: params.aspectRatio,
    imageSize: params.settings.imageSize || '2K',
  };
  if (params.transparent) {
    imageConfig.background = 'TRANSPARENT';
  }

  const res = await fetch(
    `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = (await res.text()).slice(0, 260);
    throw new Error(`Gemini API error (HTTP ${res.status}): ${errText}`);
  }

  const json = (await res.json()) as {
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{
      finishReason?: string;
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
          inline_data?: { mime_type?: string; data?: string };
        }>;
      };
    }>;
  };

  if (
    json.promptFeedback?.blockReason ||
    json.candidates?.[0]?.finishReason === 'SAFETY'
  ) {
    throw new Error('Request was blocked by Google content safety filters.');
  }

  const outParts = json.candidates?.[0]?.content?.parts ?? [];
  for (const part of outParts) {
    const inline = part.inlineData ?? part.inline_data;
    if (inline?.data && inline.data.length > 100) {
      const mime =
        ('mimeType' in inline ? inline.mimeType : undefined) ||
        ('mime_type' in inline ? inline.mime_type : undefined) ||
        'image/png';
      return `data:${mime};base64,${inline.data}`;
    }
  }

  throw new Error('Gemini API succeeded but returned no image data.');
}

async function callApimartImageApi(params: {
  settings: ProviderSettings;
  images: string[];
  prompt: string;
  aspectRatio: string;
}): Promise<string> {
  const apiKey = params.settings.apimartApiKey.trim();
  if (!apiKey) {
    throw new Error('Missing APIMart API Key. Open Settings to add your key.');
  }
  const baseUrl = (
    params.settings.apimartBaseUrl || 'https://api.apimart.ai/v1'
  ).replace(/\/$/, '');
  const model = params.settings.apimartModel || 'gemini-nano-banana-3';

  const payload: Record<string, unknown> = {
    model,
    prompt: params.prompt,
    size: params.aspectRatio,
    n: 1,
    image_urls: params.images,
  };

  let res = await fetch(`${baseUrl}/images/generations`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok && (res.status === 400 || res.status === 422)) {
    res = await fetch(`${baseUrl}/images/edits`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  }

  if (!res.ok) {
    const errText = (await res.text()).slice(0, 240);
    throw new Error(`APIMart API error (HTTP ${res.status}): ${errText}`);
  }

  const json = (await res.json()) as Record<string, unknown>;
  const direct = extractImageUrl(json);
  if (direct) return direct;

  const rawData = json.data;
  const taskId =
    (typeof json.task_id === 'string' && json.task_id) ||
    (rawData &&
      typeof rawData === 'object' &&
      !Array.isArray(rawData) &&
      typeof (rawData as Record<string, unknown>).task_id === 'string' &&
      ((rawData as Record<string, unknown>).task_id as string)) ||
    (Array.isArray(rawData) &&
      rawData[0] &&
      typeof rawData[0] === 'object' &&
      typeof (rawData[0] as Record<string, unknown>).task_id === 'string' &&
      ((rawData[0] as Record<string, unknown>).task_id as string)) ||
    null;

  if (!taskId) {
    throw new Error('APIMart returned neither an image nor a task ID.');
  }

  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2500));
    const pollRes = await fetch(
      `${baseUrl}/tasks/${encodeURIComponent(taskId)}?language=en`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
      }
    );
    if (!pollRes.ok) {
      throw new Error(`Failed to poll task status (HTTP ${pollRes.status}).`);
    }
    const pollJson = (await pollRes.json()) as Record<string, unknown>;
    const body =
      pollJson.data && typeof pollJson.data === 'object'
        ? (pollJson.data as Record<string, unknown>)
        : pollJson;
    const status = String(body.status ?? '').toLowerCase();
    if (status === 'completed' || status === 'succeeded' || status === 'success') {
      const url = extractImageUrl(body.result ?? body);
      if (url) return url;
      throw new Error('Task completed without an image URL.');
    }
    if (status === 'failed' || status === 'cancelled' || status === 'error') {
      throw new Error(
        typeof body.error === 'string' ? body.error : 'Image generation failed.'
      );
    }
  }

  throw new Error('Image generation timed out after 120 seconds.');
}

function buildSurgicalPrompt(params: {
  action: FlowActionKind;
  targetLabel: string;
  userPrompt?: string;
  hexColor?: string;
  hasGuideImage: boolean;
  hasRefImage: boolean;
}): string {
  const regionRef = params.hasGuideImage
    ? `the "${params.targetLabel}" highlighted with a magenta outline in Image 2`
    : `the "${params.targetLabel}"`;

  switch (params.action) {
    case 'recolor':
      return [
        `Edit Image 1 strictly inside ${regionRef}.`,
        `Change the color of ONLY this ${params.targetLabel} to exact hex color ${params.hexColor}.`,
        'Preserve realistic fabric/surface texture, natural shadows, highlights, folds, and lighting.',
        'Do NOT alter any other object, face, background, typography, or border outside the highlighted region. Keep everything else 100% pixel-identical to Image 1.',
      ].join(' ');

    case 'edit':
      return [
        `Edit Image 1 strictly inside ${regionRef}.`,
        `Instruction: ${params.userPrompt || 'Refine this object naturally.'}`,
        params.hasRefImage
          ? 'Use Image 3 as the visual style/object reference for this replacement.'
          : '',
        'Keep every single pixel outside the highlighted region 100% identical to Image 1 (faces, other photos, layout, typography, lighting).',
      ]
        .filter(Boolean)
        .join(' ');

    case 'extract':
      return [
        `From Image 1, isolate and extract ONLY ${regionRef} onto a 100% transparent RGBA background.`,
        'Preserve the exact position, scale, framing, lighting, and crisp edges of the extracted subject.',
        'Remove all surrounding background and other objects completely.',
      ].join(' ');

    case 'remove_bg':
      return [
        'Keep the primary foreground subject from Image 1 with crisp, natural edges and remove the entire background to 100% transparent RGBA.',
        'Do not crop or distort the subject.',
      ].join(' ');

    case 'erase':
      return [
        `In Image 1, completely remove ${regionRef} and seamlessly reconstruct the natural background behind it.`,
        'Keep every other element, person, text, and region outside the highlighted area 100% identical to Image 1.',
      ].join(' ');

    case 'split_layers':
      return `Isolate ${regionRef} cleanly onto a transparent RGBA background.`;
  }
}

export interface RunFlowActionResult {
  newVersionDataUrl?: string;
  extractedLayerDataUrl?: string;
  actionLabel: string;
}

export async function runFlowAction(params: {
  action: FlowActionKind;
  baseDataUrl: string;
  width: number;
  height: number;
  targetLabel: string;
  box: NormalizedBox | null;
  brushMaskDataUrl: string | null;
  userPrompt?: string;
  hexColor?: string;
  referenceImageDataUrl?: string | null;
  settings: ProviderSettings;
}): Promise<RunFlowActionResult> {
  const {
    action,
    baseDataUrl,
    width,
    height,
    targetLabel,
    box,
    brushMaskDataUrl,
    userPrompt,
    hexColor,
    referenceImageDataUrl,
    settings,
  } = params;

  // Demo mode: instant local HTML5 Canvas preview so anyone can test UX without an API key
  if (settings.provider === 'demo') {
    await new Promise((r) => setTimeout(r, 420));
    if (action === 'recolor') {
      const recolored = await demoRecolorRegion(
        baseDataUrl,
        box,
        brushMaskDataUrl,
        hexColor || '#10B981'
      );
      return {
        newVersionDataUrl: recolored,
        actionLabel: `Recolor ${targetLabel} (${hexColor})`,
      };
    }
    if (action === 'edit') {
      // Simple keyword-to-color hint in demo mode, otherwise warm emerald tint
      const p = (userPrompt || '').toLowerCase();
      const demoHex = p.includes('green')
        ? '#10B981'
        : p.includes('blue')
          ? '#3B82F6'
          : p.includes('red')
            ? '#EF4444'
            : p.includes('purple')
              ? '#8B5CF6'
              : p.includes('yellow') || p.includes('gold')
                ? '#EAB308'
                : '#10B981';
      const edited = await demoRecolorRegion(baseDataUrl, box, brushMaskDataUrl, demoHex);
      return {
        newVersionDataUrl: edited,
        actionLabel: `Edit ${targetLabel}`,
      };
    }
    if (action === 'extract' || action === 'remove_bg') {
      const cutout = await demoExtractRegion(baseDataUrl, box, brushMaskDataUrl);
      return {
        extractedLayerDataUrl: cutout,
        actionLabel: action === 'remove_bg' ? 'Remove background' : `Extract ${targetLabel}`,
      };
    }
    if (action === 'erase') {
      const erased = await demoEraseRegion(baseDataUrl, box, brushMaskDataUrl);
      return {
        newVersionDataUrl: erased,
        actionLabel: `Erase ${targetLabel}`,
      };
    }
    // split_layers
    const [cutout, cleanedBg] = await Promise.all([
      demoExtractRegion(baseDataUrl, box, brushMaskDataUrl),
      demoEraseRegion(baseDataUrl, box, brushMaskDataUrl),
    ]);
    return {
      newVersionDataUrl: cleanedBg,
      extractedLayerDataUrl: cutout,
      actionLabel: `Split ${targetLabel} + BG`,
    };
  }

  const aspectRatio = inferAspectRatio(width, height);
  const hasRegion = Boolean(box || brushMaskDataUrl);
  const guideImage = hasRegion
    ? await renderSelectionGuideImage(baseDataUrl, box, brushMaskDataUrl)
    : null;

  const invokeModel = async (kind: FlowActionKind, transparent: boolean): Promise<string> => {
    const prompt = buildSurgicalPrompt({
      action: kind,
      targetLabel,
      userPrompt,
      hexColor,
      hasGuideImage: Boolean(guideImage),
      hasRefImage: Boolean(referenceImageDataUrl),
    });

    const images = [baseDataUrl];
    if (guideImage) images.push(guideImage);
    if (referenceImageDataUrl && kind === 'edit') images.push(referenceImageDataUrl);

    if (settings.provider === 'gemini') {
      return callGeminiImageApi({
        settings,
        images,
        prompt,
        aspectRatio,
        transparent,
      });
    }
    return callApimartImageApi({
      settings,
      images,
      prompt,
      aspectRatio,
    });
  };

  if (action === 'split_layers') {
    const [extracted, erased] = await Promise.all([
      invokeModel('extract', true),
      invokeModel('erase', false),
    ]);
    const finalBg =
      settings.strictPixelLock && hasRegion
        ? await compositeWithPixelLock(baseDataUrl, erased, box, brushMaskDataUrl)
        : erased;
    return {
      newVersionDataUrl: finalBg,
      extractedLayerDataUrl: extracted,
      actionLabel: `Split ${targetLabel} + BG`,
    };
  }

  const isTransparent = action === 'extract' || action === 'remove_bg';
  const rawResult = await invokeModel(action, isTransparent);

  if (isTransparent) {
    return {
      extractedLayerDataUrl: rawResult,
      actionLabel:
        action === 'remove_bg' ? 'Remove background' : `Extract ${targetLabel}`,
    };
  }

  const finalImage =
    settings.strictPixelLock && hasRegion
      ? await compositeWithPixelLock(baseDataUrl, rawResult, box, brushMaskDataUrl)
      : rawResult;

  const actionLabel =
    action === 'recolor'
      ? `Recolor ${targetLabel} (${hexColor})`
      : action === 'erase'
        ? `Erase ${targetLabel}`
        : `Edit ${targetLabel}`;

  return {
    newVersionDataUrl: finalImage,
    actionLabel,
  };
}
