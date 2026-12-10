import type {
  DetectedCategory,
  DetectedObject,
  FlowActionKind,
  NormalizedBox,
  ProviderSettings,
} from '../types/editor';
import {
  buildSegmentationOverlay,
  compositeWithPixelLock,
  demoAddTypographyOverlay,
  demoEraseRegion,
  demoExtractRegion,
  demoRecolorRegion,
  demoReplacePropRegion,
  getOpaqueBoundingBox,
  inferAspectRatio,
  normalizeLayerToCanvas,
  renderLayerPreviewForNaming,
  renderMultiBoxGuideImage,
  renderPointGuideImage,
  renderSelectionGuideImage,
} from './canvas-utils';
import { DEMO_PROP_VASE_URL } from './demo-asset';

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

function extractGeminiResponseMedia(json: unknown): {
  images: string[];
  texts: string[];
} {
  const images: string[] = [];
  const texts: string[] = [];
  if (!json || typeof json !== 'object') return { images, texts };

  const root = json as Record<string, unknown>;

  const pushImageBlock = (item: Record<string, unknown>) => {
    const data =
      typeof item.data === 'string' && item.data.length > 100 ? item.data : null;
    if (!data) return;
    const mime =
      (typeof item.mime_type === 'string' && item.mime_type) ||
      (typeof item.mimeType === 'string' && item.mimeType) ||
      'image/png';
    images.push(`data:${mime};base64,${data}`);
  };

  // 1. v1beta/interactions `outputs` array
  if (Array.isArray(root.outputs)) {
    for (const item of root.outputs) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (rec.type === 'image') {
        pushImageBlock(rec);
      } else if (rec.type === 'text' && typeof rec.text === 'string') {
        texts.push(rec.text);
      }
    }
  }

  // 2. v1beta/interactions `steps` array (multi-layer decomposition responses)
  if (images.length === 0 && Array.isArray(root.steps)) {
    for (const step of root.steps) {
      if (!step || typeof step !== 'object') continue;
      const s = step as Record<string, unknown>;
      if (s.type === 'model_output' && Array.isArray(s.content)) {
        for (const item of s.content) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          if (rec.type === 'image') {
            pushImageBlock(rec);
          } else if (rec.type === 'text' && typeof rec.text === 'string') {
            texts.push(rec.text);
          }
        }
      }
    }
  }

  // 3. Single `output_image` field
  if (
    images.length === 0 &&
    root.output_image &&
    typeof root.output_image === 'object'
  ) {
    pushImageBlock(root.output_image as Record<string, unknown>);
  }

  // 4. Standard `generateContent` `candidates` fallback
  if (images.length === 0 && Array.isArray(root.candidates)) {
    const first = root.candidates[0] as
      | {
          content?: {
            parts?: Array<{
              text?: string;
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }>;
          };
        }
      | undefined;
    const parts = first?.content?.parts ?? [];
    for (const part of parts) {
      if (typeof part.text === 'string' && part.text.trim()) {
        texts.push(part.text);
      }
      const inline = part.inlineData ?? part.inline_data;
      if (inline?.data && inline.data.length > 100) {
        const mime =
          ('mimeType' in inline ? inline.mimeType : undefined) ||
          ('mime_type' in inline ? inline.mime_type : undefined) ||
          'image/png';
        images.push(`data:${mime};base64,${inline.data}`);
      }
    }
  }

  return { images, texts };
}

function normalizeCategory(raw: unknown, label: string): DetectedCategory {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    s === 'garment' ||
    s === 'accessory' ||
    s === 'prop' ||
    s === 'text' ||
    s === 'person' ||
    s === 'background'
  ) {
    return s;
  }
  const l = label.toLowerCase();
  if (/top|shirt|sweater|jacket|coat|dress|skirt|jean|pant|short|hoodie|cardigan|blouse|sleeve|outfit/.test(l)) {
    return 'garment';
  }
  if (/bag|purse|tote|sunglass|glass|necklace|earring|watch|hat|cap|shoe|boot|belt|phone|jewelry|scarf|hair|face/.test(l)) {
    return 'accessory';
  }
  if (/text|title|headline|subtitle|arrow|badge|label|logo|cta|sat|sun|mon|tue|wed|thu|fri|price/.test(l)) {
    return 'text';
  }
  if (/background|sky|beach|ocean|wall|floor|street|room|mirror|counter|panel|frame/.test(l)) {
    return 'background';
  }
  if (/woman|man|person|model|girl|boy|people/.test(l)) {
    return 'person';
  }
  return 'prop';
}

function boxArea(box: NormalizedBox): number {
  return Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1]);
}

function computeIoU(a: NormalizedBox, b: NormalizedBox): number {
  const interY1 = Math.max(a[0], b[0]);
  const interX1 = Math.max(a[1], b[1]);
  const interY2 = Math.min(a[2], b[2]);
  const interX2 = Math.min(a[3], b[3]);
  const interArea = Math.max(0, interY2 - interY1) * Math.max(0, interX2 - interX1);
  if (interArea <= 0) return 0;
  const unionArea = boxArea(a) + boxArea(b) - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
}

export function sortObjectsForDom(objects: DetectedObject[]): DetectedObject[] {
  // CRITICAL: Sort LARGEST-AREA-FIRST so smaller details render LAST in DOM and sit ON TOP for hover & click!
  return [...objects].sort((a, b) => boxArea(b.box) - boxArea(a.box));
}

function mergeAndDedupeObjects(lists: DetectedObject[][]): DetectedObject[] {
  const flat = lists.flat();
  const kept: DetectedObject[] = [];
  for (const candidate of flat) {
    const dupIdx = kept.findIndex(
      (existing) => computeIoU(existing.box, candidate.box) > 0.72
    );
    if (dupIdx === -1) {
      kept.push(candidate);
    } else {
      // Prefer more specific non-person categories or longer descriptive labels
      const existing = kept[dupIdx];
      const existingIsGeneric = existing.category === 'person';
      const candidateIsGeneric = candidate.category === 'person';
      if (
        (existingIsGeneric && !candidateIsGeneric) ||
        (existingIsGeneric === candidateIsGeneric &&
          candidate.label.length > existing.label.length)
      ) {
        kept[dupIdx] = candidate;
      }
    }
  }
  return sortObjectsForDom(kept);
}

async function parseDetectedObjectsJson(
  rawText: string,
  source: 'ai' | 'demo' = 'ai',
  defaultCategory?: DetectedCategory
): Promise<DetectedObject[]> {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\[[\s\S]*\]/) ?? cleaned.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error('Could not parse object bounding boxes from vision model.');
    }
    parsed = JSON.parse(match[0]);
  }

  const arr = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed] : [];

  const objects: DetectedObject[] = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i] as Record<string, unknown>;
    const box = item.box_2d ?? item.box;
    if (!Array.isArray(box) || box.length !== 4) continue;
    const [rawYmin, rawXmin, rawYmax, rawXmax] = box.map(Number);
    if ([rawYmin, rawXmin, rawYmax, rawXmax].some((n) => Number.isNaN(n))) continue;
    const ymin = clampCoord(Math.min(rawYmin, rawYmax));
    const ymax = clampCoord(Math.max(rawYmin, rawYmax));
    const xmin = clampCoord(Math.min(rawXmin, rawXmax));
    const xmax = clampCoord(Math.max(rawXmin, rawXmax));
    // Lower threshold (8/1000) so small jewelry, sunglasses, and day labels (SAT./SUN.) are preserved
    if (ymax - ymin < 8 || xmax - xmin < 8) continue;

    const rawName =
      (typeof item.name === 'string' && item.name.trim()) ||
      (typeof item.description === 'string' && item.description.trim()) ||
      (typeof item.label === 'string' && item.label.trim()) ||
      '';
    const isGeneric = /^(prop|text|garment|accessory|object|item|background|subject|element)$/i.test(
      rawName
    );
    const category = normalizeCategory(item.category ?? defaultCategory, rawName);
    const label =
      rawName && !isGeneric
        ? rawName.slice(0, 36)
        : category === 'text'
          ? `Text Block ${i + 1}`
          : category === 'garment'
            ? `Garment ${i + 1}`
            : category === 'accessory'
              ? `Accessory ${i + 1}`
              : category === 'background'
                ? `Background ${i + 1}`
                : `Detail ${i + 1}`;

    let rawMaskDataUrl: string | undefined;
    let maskDataUrl: string | undefined;
    if (typeof item.mask === 'string' && item.mask.length > 40) {
      rawMaskDataUrl = item.mask.startsWith('data:image/')
        ? item.mask
        : `data:image/png;base64,${item.mask}`;
      const overlay = await buildSegmentationOverlay(rawMaskDataUrl);
      if (overlay) {
        maskDataUrl = overlay;
      }
    }

    objects.push({
      id: `${source}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${i}`,
      label,
      box: [ymin, xmin, ymax, xmax],
      source,
      maskDataUrl,
      rawMaskDataUrl,
      category,
    });
  }

  return sortObjectsForDom(objects);
}

const ECOMMERCE_PASS_PROMPTS: Array<{
  category: DetectedCategory;
  prompt: string;
}> = [
  {
    category: 'garment',
    prompt:
      'E-commerce fashion detail detection: NEVER group a whole person into one full-body box. Detect EVERY individual garment and wearable accessory across ALL models and ALL panels separately: every top/shirt/sweater/jacket, skirt/pants/jeans/sweatpants, bag/purse/tote/shopping bag, sunglasses/glasses, necklace/jewelry, handheld smartphone, shoes, and hats. For each item set "name" to a specific 2-4 word visual description like "Brown Long-Sleeve Top", "White Maxi Skirt", "Gold Pendant Necklace", "Woven Straw Bag", "Dark Blue Jeans", "Handheld Phone" — NEVER use generic words like "garment", "accessory", "prop", "object", or "item".',
  },
  {
    category: 'prop',
    prompt:
      'E-commerce prop & scene detection: Detect EVERY distinct non-clothing object, prop, product, mug, cup, plant/herbs, fruit bowl, furniture/counter, and each distinct panel background/scene separately. Do NOT return people or clothing. For each item set "name" to a specific 2-3 word visual description like "Ceramic Mug", "Potted Herbs", "Fruit Bowl", "Beach Background", "Kitchen Counter" — NEVER use generic words like "prop", "object", "item", or "background".',
  },
  {
    category: 'text',
    prompt:
      'E-commerce typography & graphic overlay detection: Detect EVERY separate text block, headline, subtitle, CTA button, arrow graphic, day/category label (e.g. "SAT.", "SUN."), price tag, badge, or logo individually. For each item set "name" to a specific 2-4 word visual description quoting or describing the text/graphic (e.g. "Effortless Outfit Headline", "Easy Time-Efficient Subtitle", "More Style Outfits Arrow", "SAT. Label", "SUN. Label") — NEVER use the generic word "text" alone.',
  },
];

const DETECTION_RESPONSE_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      name: {
        type: 'STRING',
        description:
          'Specific 2-4 word visual name of this exact item (e.g. "Brown Long-Sleeve Top", "White Maxi Skirt", "Ceramic Mug", "Pink Style Arrow", "SAT. Label"). NEVER output generic words like "prop", "text", "garment", "accessory", "object", or "item".',
      },
      box_2d: {
        type: 'ARRAY',
        items: { type: 'INTEGER' },
        description: '[ymin, xmin, ymax, xmax] integers in 0..1000 normalized coordinates',
      },
      category: {
        type: 'STRING',
        enum: ['garment', 'accessory', 'prop', 'text', 'background'],
      },
    },
    required: ['name', 'box_2d', 'category'],
  },
};

async function runGeminiDetectionPass(
  imageDataUrl: string,
  prompt: string,
  defaultCategory: DetectedCategory,
  settings: ProviderSettings
): Promise<DetectedObject[]> {
  const geminiKey = settings.geminiApiKey.trim();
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
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: DETECTION_RESPONSE_SCHEMA,
          temperature: 0.15,
          thinkingConfig: {
            thinkingBudget: 0,
          },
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
  return parseDetectedObjectsJson(rawText, 'ai', defaultCategory);
}

export async function detectObjects(
  imageDataUrl: string,
  settings: ProviderSettings
): Promise<{ objects: DetectedObject[]; note?: string }> {
  const geminiKey = settings.geminiApiKey.trim();
  const apimartKey = settings.apimartApiKey.trim();

  if (geminiKey) {
    const settled = await Promise.allSettled(
      ECOMMERCE_PASS_PROMPTS.map((pass) =>
        runGeminiDetectionPass(imageDataUrl, pass.prompt, pass.category, settings)
      )
    );
    const lists: DetectedObject[][] = [];
    let firstErr: unknown = null;
    for (const r of settled) {
      if (r.status === 'fulfilled') {
        lists.push(r.value);
      } else if (!firstErr) {
        firstErr = r.reason;
      }
    }
    const merged = mergeAndDedupeObjects(lists);
    if (merged.length === 0 && firstErr) {
      throw firstErr;
    }
    return { objects: merged };
  }

  // Fallback to APIMart / OpenAI-compatible vision chat endpoint when user only configured APIMart
  if (apimartKey) {
    const baseUrl = (
      settings.apimartBaseUrl || 'https://api.apimart.ai/v1'
    ).replace(/\/$/, '');
    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apimartKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gemini-2.5-flash',
          temperature: 0.15,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: 'E-commerce detail detection: Do NOT group whole people into single boxes. Detect 20 to 40 individual garments (tops, skirts, jeans, pants), accessories (bags, sunglasses, necklaces, phones), props (mugs, plants, bowls), and text/badges/arrows separately. Return ONLY a JSON array of objects with exact keys "label", "box_2d" ([ymin, xmin, ymax, xmax] integers 0..1000), and "category" ("garment"|"accessory"|"prop"|"text"|"background").',
                },
                {
                  type: 'image_url',
                  image_url: { url: imageDataUrl },
                },
              ],
            },
          ],
        }),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawText = json.choices?.[0]?.message?.content ?? '[]';
        const objects = await parseDetectedObjectsJson(rawText, 'ai');
        if (objects.length > 0) {
          return { objects };
        }
      }
    } catch {
      // Fall through to demo placeholder boxes with explanatory note
    }
  }

  return {
    objects: [
      { id: `auto-${Date.now()}-1`, label: 'Left Subject', box: [180, 60, 820, 340], source: 'demo', category: 'garment' },
      { id: `auto-${Date.now()}-2`, label: 'Center Subject', box: [150, 355, 850, 645], source: 'demo', category: 'garment' },
      { id: `auto-${Date.now()}-3`, label: 'Right Subject', box: [180, 660, 820, 940], source: 'demo', category: 'garment' },
    ],
    note: 'Add a Gemini API key in Settings for 3-pass e-commerce detail detection, or use Wand / Box / Brush tools.',
  };
}

export async function detectObjectAtPoint(
  imageDataUrl: string,
  nx: number,
  ny: number,
  settings: ProviderSettings
): Promise<DetectedObject> {
  const geminiKey = settings.geminiApiKey.trim();
  if (!geminiKey) {
    const ymin = clampCoord(ny - 75);
    const xmin = clampCoord(nx - 65);
    const ymax = clampCoord(ny + 75);
    const xmax = clampCoord(nx + 65);
    return {
      id: `wand-${Date.now()}`,
      label: `Detail (${Math.round(nx / 10)}%, ${Math.round(ny / 10)}%)`,
      box: [ymin, xmin, ymax, xmax],
      source: 'manual',
      category: 'prop',
    };
  }

  const guide = await renderPointGuideImage(imageDataUrl, nx, ny);
  const prompt = `Identify the EXACT smallest specific visual detail or sub-object directly under the cyan crosshair with the red center dot at normalized coordinates (x=${nx}, y=${ny}) in 0..1000 space (for example: just the sunglasses, just the necklace, just the top, just the skirt, just the mug, just the pink arrow, or just the text label — NEVER the whole person if a specific garment or accessory is under the crosshair). Return ONLY a JSON object with exact keys "label" (2-4 concise words), "box_2d" ([ymin, xmin, ymax, xmax] integers 0..1000 tightly wrapping that specific detail), and "category" ("garment"|"accessory"|"prop"|"text"|"background").`;

  const objs = await runGeminiDetectionPass(guide, prompt, 'prop', settings);
  if (objs.length > 0) {
    return objs[0];
  }

  return {
    id: `wand-${Date.now()}`,
    label: `Detail (${Math.round(nx / 10)}%, ${Math.round(ny / 10)}%)`,
    box: [clampCoord(ny - 70), clampCoord(nx - 60), clampCoord(ny + 70), clampCoord(nx + 60)],
    source: 'manual',
    category: 'prop',
  };
}

async function callGeminiImageApi(params: {
  settings: ProviderSettings;
  images: string[];
  prompt: string;
  aspectRatio: string;
  mode?: 'standard' | 'transparent' | 'decompose';
}): Promise<{ images: string[]; texts: string[] }> {
  const apiKey = params.settings.geminiApiKey.trim();
  if (!apiKey) {
    throw new Error('Missing Gemini API Key. Open Settings to add your key.');
  }
  const baseUrl = (
    params.settings.geminiBaseUrl ||
    'https://generativelanguage.googleapis.com/v1beta'
  ).replace(/\/$/, '');
  const model = params.settings.geminiImageModel || 'gemini-nano-banana-3';
  const mode = params.mode ?? 'standard';
  const useInteractions = model.includes('nano-banana');

  const callGenerateContentFallback = async (): Promise<{
    images: string[];
    texts: string[];
  }> => {
    const parts: Array<Record<string, unknown>> = params.images.map((img) => ({
      inlineData: parseInlineImage(img),
    }));
    parts.push({ text: params.prompt });

    const imageConfig: Record<string, string> = {
      aspectRatio: params.aspectRatio,
      imageSize: params.settings.imageSize || '2K',
    };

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
      candidates?: Array<{ finishReason?: string }>;
    };

    if (
      json.promptFeedback?.blockReason ||
      json.candidates?.[0]?.finishReason === 'SAFETY'
    ) {
      throw new Error('Request was blocked by Google content safety filters.');
    }

    const media = extractGeminiResponseMedia(json);
    if (media.images.length === 0) {
      throw new Error('Gemini API succeeded but returned no image data.');
    }
    return media;
  };

  if (!useInteractions) {
    return callGenerateContentFallback();
  }

  // Official Gemini Nano Banana 3 `v1beta/interactions` request
  const input: Array<Record<string, unknown>> = params.images.map((img) => {
    const { mimeType, data } = parseInlineImage(img);
    return { type: 'image', mime_type: mimeType, data };
  });
  input.push({ type: 'text', text: params.prompt });

  const responseFormat: Record<string, string> = {
    type: 'image',
    mime_type: 'image/png',
    aspect_ratio: params.aspectRatio,
    image_size: params.settings.imageSize || '2K',
  };
  // Official NB3 rule: pass background: "transparent" for single cutouts,
  // but OMIT background for multi-layer decomposition so Layer 0 background stays opaque.
  if (mode === 'transparent') {
    responseFormat.background = 'transparent';
  }

  const body: Record<string, unknown> = {
    model,
    input,
    response_format: responseFormat,
  };
  if (mode === 'decompose') {
    body.generation_config = { thinking_level: 'high' };
  }

  const res = await fetch(`${baseUrl}/interactions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  // Fallback gracefully if a custom proxy only exposes :generateContent
  if (res.status === 404 || res.status === 405) {
    return callGenerateContentFallback();
  }

  if (!res.ok) {
    const errText = (await res.text()).slice(0, 260);
    throw new Error(`Gemini NB3 Interactions error (HTTP ${res.status}): ${errText}`);
  }

  const json = (await res.json()) as Record<string, unknown>;
  const media = extractGeminiResponseMedia(json);
  if (media.images.length === 0) {
    throw new Error('Gemini NB3 succeeded but returned no image data.');
  }
  return media;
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
        'Preserve the exact original pixel coordinates, scale, framing, lighting, and crisp silhouette edges (do NOT re-center, enlarge, or crop).',
        'Zero white halo or fringe around edges. Remove all surrounding background and other objects completely.',
      ].join(' ');

    case 'remove_bg':
      return [
        'Keep the primary foreground subject from Image 1 at its exact original position and scale with crisp, natural edges and remove the entire background to 100% transparent RGBA.',
        'Do not crop, re-center, or distort the subject.',
      ].join(' ');

    case 'erase':
      return [
        `In Image 1, completely remove ${regionRef} and seamlessly reconstruct the natural background behind it.`,
        'Keep every other element, person, text, and region outside the highlighted area 100% identical to Image 1.',
      ].join(' ');

    case 'split_layers':
      return `Isolate ${regionRef} cleanly at its exact original pixel coordinates and scale onto a transparent RGBA background.`;

    case 'decompose_layers':
      return [
        'Decompose this image into 4 to 6 separate full-canvas registered layers, keeping every element at its EXACT original pixel coordinates, perspective, and scale (do NOT re-center, enlarge, shrink, or crop any layer):',
        '(1) Layer 0: the clean, fully inpainted opaque background with all foreground subjects, props, and text completely removed;',
        '(2) Secondary midground subjects and props isolated at their exact original position and size on a 100% transparent RGBA background with crisp edges and zero white halo;',
        '(3) Primary foreground subject(s) isolated at their exact original position and size on a 100% transparent RGBA background;',
        '(4) Any headline, typography, or graphic overlays isolated at their exact original position and size on a 100% transparent RGBA background.',
      ].join(' ');
  }
}

export interface RunFlowActionResult {
  newVersionDataUrl?: string;
  extractedLayerDataUrl?: string;
  extractedLayerLabel?: string;
  extractedLayers?: Array<{
    label: string;
    dataUrl: string;
    box?: NormalizedBox;
  }>;
  actionLabel: string;
}

export async function identifyLayerName(params: {
  layerDataUrl: string;
  settings: ProviderSettings;
  detectedObjects?: DetectedObject[];
  fallbackName: string;
}): Promise<string> {
  const { layerDataUrl, settings, detectedObjects, fallbackName } = params;

  let geometricMatch: string | null = null;
  if (detectedObjects && detectedObjects.length > 0) {
    const bbox = await getOpaqueBoundingBox(layerDataUrl);
    if (bbox) {
      let bestIoU = 0;
      let bestLabel: string | null = null;
      for (const obj of detectedObjects) {
        const iou = computeIoU(bbox, obj.box);
        if (iou > bestIoU) {
          bestIoU = iou;
          bestLabel = obj.label;
        }
      }
      if (bestIoU >= 0.42 && bestLabel) {
        geometricMatch = bestLabel;
      }
    }
  }

  const geminiKey = settings.geminiApiKey.trim();
  if (geminiKey) {
    try {
      const preview = await renderLayerPreviewForNaming(layerDataUrl, 384);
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
                  { inlineData: parseInlineImage(preview) },
                  {
                    text: 'Name the exact main object, garment, prop, or text visible in this isolated cutout layer in 2 to 5 concise words (e.g., "Black Long-Sleeve Top", "White Maxi Skirt", "Headline Text Banner", "Pink Style Arrow", "Ceramic Mug"). Output ONLY the short layer name with no quotes or punctuation.',
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 28,
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const raw = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        const cleaned = raw
          .replace(/^["'`\-\s]+|["'`.\s]+$/g, '')
          .replace(/\s+/g, ' ')
          .slice(0, 36);
        if (cleaned.length >= 2) {
          return cleaned;
        }
      }
    } catch {
      // Fall back to geometric match or fallbackName
    }
  }

  return geometricMatch ?? fallbackName;
}

export async function runFlowAction(params: {
  action: FlowActionKind;
  baseDataUrl: string;
  width: number;
  height: number;
  targetLabel: string;
  box: NormalizedBox | null;
  brushMaskDataUrl: string | null;
  objectMaskDataUrl?: string | null;
  detectedObjects?: DetectedObject[];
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
    objectMaskDataUrl,
    detectedObjects,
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
        hexColor || '#10B981',
        objectMaskDataUrl
      );
      return {
        newVersionDataUrl: recolored,
        actionLabel: `Recolor ${targetLabel} (${hexColor})`,
      };
    }
    if (action === 'edit') {
      const p = (userPrompt || '').toLowerCase();
      // 1. Editorial text / title / caption overlay
      if (
        /text|title|headline|typography|caption|intro|atelier|lookbook|文字|文本|标题|介绍|文案/.test(
          p
        )
      ) {
        const withText = await demoAddTypographyOverlay(
          baseDataUrl,
          box,
          userPrompt || ''
        );
        return {
          newVersionDataUrl: withText,
          actionLabel: 'Add Editorial Text',
        };
      }
      // 2. Photorealistic prop replacement (e.g. Glass Table Lamp -> Ceramic Floral Vase)
      if (
        /replace|swap|vase|flower|floral|botanical|cup|coffee|换|替换|更换|花瓶|道具/.test(
          p
        ) &&
        (targetLabel.toLowerCase().includes('lamp') ||
          (box && box[0] >= 740 && box[1] >= 440))
      ) {
        const replaced = await demoReplacePropRegion(
          baseDataUrl,
          DEMO_PROP_VASE_URL,
          box ?? [790, 485, 1000, 795]
        );
        return {
          newVersionDataUrl: replaced,
          actionLabel: `Replace ${targetLabel}`,
        };
      }
      // 3. Smart chroma-preserving recolor fallback
      const demoHex =
        p.includes('green') || p.includes('绿') || p.includes('emerald')
          ? '#0F766E'
          : p.includes('blue') || p.includes('蓝') || p.includes('navy')
            ? '#1D4ED8'
            : p.includes('red') || p.includes('红')
              ? '#DC2626'
              : p.includes('purple') || p.includes('紫')
                ? '#7C3AED'
                : p.includes('yellow') || p.includes('gold') || p.includes('黄') || p.includes('金')
                  ? '#D97706'
                  : p.includes('pink') || p.includes('粉')
                    ? '#DB2777'
                    : p.includes('orange') || p.includes('橙')
                      ? '#EA580C'
                      : p.includes('black') || p.includes('黑')
                        ? '#18181B'
                        : p.includes('gray') || p.includes('grey') || p.includes('灰')
                          ? '#71717A'
                          : '#0F766E';
      const edited = await demoRecolorRegion(
        baseDataUrl,
        box,
        brushMaskDataUrl,
        demoHex,
        objectMaskDataUrl
      );
      return {
        newVersionDataUrl: edited,
        actionLabel: `Edit ${targetLabel}`,
      };
    }
    if (action === 'extract' || action === 'remove_bg') {
      const cutout = await demoExtractRegion(
        baseDataUrl,
        box,
        brushMaskDataUrl,
        objectMaskDataUrl
      );
      return {
        extractedLayerDataUrl: cutout,
        actionLabel: action === 'remove_bg' ? 'Remove background' : `Extract ${targetLabel}`,
      };
    }
    if (action === 'erase') {
      const erased = await demoEraseRegion(
        baseDataUrl,
        box,
        brushMaskDataUrl,
        objectMaskDataUrl
      );
      return {
        newVersionDataUrl: erased,
        actionLabel: `Erase ${targetLabel}`,
      };
    }
    if (action === 'decompose_layers') {
      const objs =
        detectedObjects && detectedObjects.length > 0
          ? detectedObjects.slice(0, 6)
          : [
              { id: 'd1', label: 'Left Subject', box: [180, 60, 820, 340] as NormalizedBox, source: 'demo' as const },
              { id: 'd2', label: 'Center Subject', box: [150, 355, 850, 645] as NormalizedBox, source: 'demo' as const },
              { id: 'd3', label: 'Right Subject', box: [180, 660, 820, 940] as NormalizedBox, source: 'demo' as const },
            ];
      const extractedLayers = await Promise.all(
        objs.map(async (obj) => ({
          label: obj.label,
          box: obj.box,
          dataUrl: await demoExtractRegion(
            baseDataUrl,
            obj.box,
            null,
            obj.rawMaskDataUrl
          ),
        }))
      );
      let cleanedBg = baseDataUrl;
      for (const obj of objs) {
        cleanedBg = await demoEraseRegion(
          cleanedBg,
          obj.box,
          null,
          obj.rawMaskDataUrl
        );
      }
      return {
        newVersionDataUrl: cleanedBg,
        extractedLayers,
        actionLabel: `Decomposed (${extractedLayers.length} layers)`,
      };
    }
    // split_layers
    const [cutout, cleanedBg] = await Promise.all([
      demoExtractRegion(baseDataUrl, box, brushMaskDataUrl, objectMaskDataUrl),
      demoEraseRegion(baseDataUrl, box, brushMaskDataUrl, objectMaskDataUrl),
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

  const invokeModel = async (
    kind: FlowActionKind,
    mode: 'standard' | 'transparent' | 'decompose'
  ): Promise<{ images: string[]; texts: string[] }> => {
    const prompt = buildSurgicalPrompt({
      action: kind,
      targetLabel,
      userPrompt,
      hexColor,
      hasGuideImage: Boolean(guideImage && kind !== 'decompose_layers'),
      hasRefImage: Boolean(referenceImageDataUrl),
    });

    const images = [baseDataUrl];
    if (guideImage && kind !== 'decompose_layers') images.push(guideImage);
    if (referenceImageDataUrl && kind === 'edit') images.push(referenceImageDataUrl);

    if (settings.provider === 'gemini') {
      return callGeminiImageApi({
        settings,
        images,
        prompt,
        aspectRatio,
        mode,
      });
    }
    const url = await callApimartImageApi({
      settings,
      images,
      prompt,
      aspectRatio,
    });
    return { images: [url], texts: [] };
  };

  // Full-scene multi-layer decomposition (NB3 v1beta/interactions + fallback)
  if (action === 'decompose_layers') {
    if (settings.provider === 'gemini') {
      const res = await invokeModel('decompose_layers', 'decompose');
      if (res.images.length >= 2) {
        const bgNorm = await normalizeLayerToCanvas(res.images[0], width, height, {
          cleanEdgeFringe: false,
        });
        const fgLayers = await Promise.all(
          res.images.slice(1).map(async (imgUrl, idx) => {
            const norm = await normalizeLayerToCanvas(imgUrl, width, height, {
              cleanEdgeFringe: true,
            });
            const fallbackName =
              idx === 0
                ? 'Foreground Subject'
                : idx === 1
                  ? 'Midground Elements'
                  : `Layer ${idx + 1}`;
            const label = await identifyLayerName({
              layerDataUrl: norm.dataUrl,
              settings,
              detectedObjects,
              fallbackName,
            });
            return {
              label,
              dataUrl: norm.dataUrl,
            };
          })
        );
        return {
          newVersionDataUrl: bgNorm.dataUrl,
          extractedLayers: fgLayers,
          actionLabel: `Decomposed (${fgLayers.length} layers)`,
        };
      }
    }

    // Fallback: extract top detected objects in parallel + erase background
    let objs = detectedObjects && detectedObjects.length > 0 ? detectedObjects : [];
    if (objs.length === 0) {
      const det = await detectObjects(baseDataUrl, settings);
      objs = det.objects;
    }
    const targets = objs.slice(0, 4);
    const [bgRes, ...layerResults] = await Promise.all([
      invokeModel('erase', 'standard'),
      ...targets.map(async (obj) => {
        const objGuide = await renderSelectionGuideImage(baseDataUrl, obj.box, null);
        const prompt = buildSurgicalPrompt({
          action: 'extract',
          targetLabel: obj.label,
          hasGuideImage: true,
          hasRefImage: false,
        });
        const rawUrl =
          settings.provider === 'gemini'
            ? (
                await callGeminiImageApi({
                  settings,
                  images: [baseDataUrl, objGuide],
                  prompt,
                  aspectRatio,
                  mode: 'transparent',
                })
              ).images[0]
            : await callApimartImageApi({
                settings,
                images: [baseDataUrl, objGuide],
                prompt,
                aspectRatio,
              });
        const norm = await normalizeLayerToCanvas(rawUrl, width, height, {
          cleanEdgeFringe: true,
        });
        return { label: obj.label, box: obj.box, dataUrl: norm.dataUrl };
      }),
    ]);

    const bgNorm = await normalizeLayerToCanvas(bgRes.images[0], width, height, {
      cleanEdgeFringe: false,
    });
    return {
      newVersionDataUrl: bgNorm.dataUrl,
      extractedLayers: layerResults,
      actionLabel: `Decomposed (${layerResults.length} layers)`,
    };
  }

  const isGenericTarget =
    targetLabel === 'Subject' ||
    targetLabel === 'Selected Area' ||
    targetLabel === 'Masked Area';

  if (action === 'split_layers') {
    const [extractedRes, erasedRes] = await Promise.all([
      invokeModel('extract', 'transparent'),
      invokeModel('erase', 'standard'),
    ]);
    const extractedNorm = await normalizeLayerToCanvas(
      extractedRes.images[0],
      width,
      height,
      { cleanEdgeFringe: true }
    );
    const layerLabel = isGenericTarget
      ? await identifyLayerName({
          layerDataUrl: extractedNorm.dataUrl,
          settings,
          detectedObjects,
          fallbackName: targetLabel,
        })
      : targetLabel;
    const finalBg =
      settings.strictPixelLock && hasRegion
        ? await compositeWithPixelLock(
            baseDataUrl,
            erasedRes.images[0],
            box,
            brushMaskDataUrl,
            12,
            objectMaskDataUrl
          )
        : erasedRes.images[0];
    return {
      newVersionDataUrl: finalBg,
      extractedLayerDataUrl: extractedNorm.dataUrl,
      extractedLayerLabel: layerLabel,
      actionLabel: `Split ${layerLabel} + BG`,
    };
  }

  const isTransparent = action === 'extract' || action === 'remove_bg';
  const rawRes = await invokeModel(action, isTransparent ? 'transparent' : 'standard');
  const rawResult = rawRes.images[0];

  if (isTransparent) {
    const norm = await normalizeLayerToCanvas(rawResult, width, height, {
      cleanEdgeFringe: true,
    });
    const layerLabel =
      action === 'remove_bg' || isGenericTarget
        ? await identifyLayerName({
            layerDataUrl: norm.dataUrl,
            settings,
            detectedObjects,
            fallbackName: action === 'remove_bg' ? 'Foreground' : targetLabel,
          })
        : targetLabel;
    return {
      extractedLayerDataUrl: norm.dataUrl,
      extractedLayerLabel: layerLabel,
      actionLabel:
        action === 'remove_bg' ? 'Remove background' : `Extract ${layerLabel}`,
    };
  }

  const finalImage =
    settings.strictPixelLock && hasRegion
      ? await compositeWithPixelLock(
          baseDataUrl,
          rawResult,
          box,
          brushMaskDataUrl,
          12,
          objectMaskDataUrl
        )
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

export async function extractElementsToLayers(params: {
  baseDataUrl: string;
  width: number;
  height: number;
  targets: DetectedObject[];
  settings: ProviderSettings;
  alsoCleanBase: boolean;
  onProgress?: (done: number, total: number, currentLabel: string) => void;
}): Promise<RunFlowActionResult> {
  const { baseDataUrl, width, height, targets, settings, alsoCleanBase, onProgress } = params;
  const total = targets.length;
  const extractedLayers: Array<{ label: string; dataUrl: string; box?: NormalizedBox }> = [];

  if (settings.provider === 'demo') {
    let cleanedBg = baseDataUrl;
    for (let i = 0; i < targets.length; i++) {
      const obj = targets[i];
      onProgress?.(i, total, obj.label);
      await new Promise((r) => setTimeout(r, 120));
      const cutout = await demoExtractRegion(baseDataUrl, obj.box, null, obj.rawMaskDataUrl);
      extractedLayers.push({ label: obj.label, dataUrl: cutout, box: obj.box });
      if (alsoCleanBase) {
        cleanedBg = await demoEraseRegion(cleanedBg, obj.box, null, obj.rawMaskDataUrl);
      }
    }
    onProgress?.(total, total, 'Done');
    return {
      newVersionDataUrl: alsoCleanBase ? cleanedBg : undefined,
      extractedLayers,
      actionLabel: `Split ${extractedLayers.length} Layer${extractedLayers.length === 1 ? '' : 's'}`,
    };
  }

  const aspectRatio = inferAspectRatio(width, height);
  const concurrency = 3;
  let completed = 0;
  const results: Array<{ label: string; dataUrl: string; box?: NormalizedBox } | null> =
    new Array(targets.length).fill(null);

  const worker = async (indices: number[]) => {
    for (const idx of indices) {
      const obj = targets[idx];
      onProgress?.(completed, total, obj.label);
      const guide = await renderSelectionGuideImage(baseDataUrl, obj.box, null);
      const prompt = buildSurgicalPrompt({
        action: 'extract',
        targetLabel: obj.label,
        hasGuideImage: true,
        hasRefImage: false,
      });
      const rawUrl =
        settings.provider === 'gemini'
          ? (
              await callGeminiImageApi({
                settings,
                images: [baseDataUrl, guide],
                prompt,
                aspectRatio,
                mode: 'transparent',
              })
            ).images[0]
          : await callApimartImageApi({
              settings,
              images: [baseDataUrl, guide],
              prompt,
              aspectRatio,
            });
      const norm = await normalizeLayerToCanvas(rawUrl, width, height, {
        cleanEdgeFringe: true,
      });
      results[idx] = { label: obj.label, dataUrl: norm.dataUrl, box: obj.box };
      completed++;
      onProgress?.(completed, total, obj.label);
    }
  };

  const buckets: number[][] = Array.from({ length: Math.min(concurrency, targets.length) }, () => []);
  targets.forEach((_, i) => buckets[i % buckets.length].push(i));
  await Promise.all(buckets.map((b) => worker(b)));

  for (const r of results) {
    if (r) extractedLayers.push(r);
  }

  let newVersionDataUrl: string | undefined;
  if (alsoCleanBase && targets.length > 0) {
    onProgress?.(total, total, 'Inpainting clean background…');
    const multiGuide = await renderMultiBoxGuideImage(
      baseDataUrl,
      targets.map((t) => t.box)
    );
    const erasePrompt =
      'In Image 1, completely remove ALL elements highlighted with magenta boxes in Image 2 and seamlessly reconstruct the natural background behind each of them. Keep every unhighlighted region 100% pixel-identical to Image 1.';
    const bgRaw =
      settings.provider === 'gemini'
        ? (
            await callGeminiImageApi({
              settings,
              images: [baseDataUrl, multiGuide],
              prompt: erasePrompt,
              aspectRatio,
              mode: 'standard',
            })
          ).images[0]
        : await callApimartImageApi({
            settings,
            images: [baseDataUrl, multiGuide],
            prompt: erasePrompt,
            aspectRatio,
          });
    const bgNorm = await normalizeLayerToCanvas(bgRaw, width, height, {
      cleanEdgeFringe: false,
    });
    newVersionDataUrl = bgNorm.dataUrl;
  }

  return {
    newVersionDataUrl,
    extractedLayers,
    actionLabel: `Split ${extractedLayers.length} Layer${extractedLayers.length === 1 ? '' : 's'}`,
  };
}
