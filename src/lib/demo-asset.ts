import type { DetectedObject, NormalizedBox } from '../types/editor';
import demoStudioUrl from '../assets/demo-studio.jpg';
import demoPropVaseUrl from '../assets/demo-prop-vase.jpg';
import {
  createEllipseMaskDataUrl,
  createPolygonMaskDataUrl,
} from './canvas-utils';

export const DEMO_PROP_VASE_URL = demoPropVaseUrl;

export interface DemoAsset {
  dataUrl: string;
  width: number;
  height: number;
  objects: DetectedObject[];
}

export function createDemoAsset(): DemoAsset {
  const polkaBox: NormalizedBox = [325, 498, 672, 852];
  const polkaMask = createPolygonMaskDataUrl(
    polkaBox,
    [
      [325, 765],
      [358, 812],
      [415, 828],
      [465, 842],
      [515, 846],
      [575, 844],
      [625, 834],
      [660, 818],
      [666, 768],
      [658, 690],
      [646, 610],
      [634, 536],
      [585, 512],
      [532, 506],
      [482, 532],
      [440, 612],
      [392, 676],
      [352, 726],
    ],
    256,
    256,
    2
  );

  const sketchbookBox: NormalizedBox = [534, 24, 734, 695];
  const sketchbookMask = createPolygonMaskDataUrl(
    sketchbookBox,
    [
      [538, 28],
      [540, 315],
      [640, 560],
      [718, 685],
      [730, 510],
      [685, 320],
      [615, 115],
    ],
    256,
    192,
    2
  );

  const lampMask = createEllipseMaskDataUrl(192, 192, 0.45, 0.46, 2);
  const scrunchieMask = createEllipseMaskDataUrl(128, 128, 0.44, 0.42, 2);

  // Editorial fashion studio portrait (682x1024)
  // Sorted largest-area-first so smaller details sit on top in DOM z-order
  const objects: DetectedObject[] = [
    {
      id: 'demo-studio-rack',
      label: 'Studio Fabric Rack',
      box: [115, 0, 920, 560],
      source: 'demo',
      category: 'background',
    },
    {
      id: 'demo-bridal-dress',
      label: 'Bridal Dress Mannequin',
      box: [265, 0, 955, 278],
      source: 'demo',
      category: 'garment',
    },
    {
      id: 'demo-sketchbook',
      label: 'Sketchbook & Pen',
      box: sketchbookBox,
      source: 'demo',
      category: 'prop',
      rawMaskDataUrl: sketchbookMask.rawMaskDataUrl,
      maskDataUrl: sketchbookMask.overlayDataUrl,
    },
    {
      id: 'demo-polka-top',
      label: 'Red Polka-Dot Top',
      box: polkaBox,
      source: 'demo',
      category: 'garment',
      rawMaskDataUrl: polkaMask.rawMaskDataUrl,
      maskDataUrl: polkaMask.overlayDataUrl,
    },
    {
      id: 'demo-white-pants',
      label: 'White High-Waist Pants',
      box: [722, 488, 1000, 900],
      source: 'demo',
      category: 'garment',
    },
    {
      id: 'demo-glass-lamp',
      label: 'Glass Table Lamp',
      box: [804, 504, 1000, 774],
      source: 'demo',
      category: 'prop',
      rawMaskDataUrl: lampMask.rawMaskDataUrl,
      maskDataUrl: lampMask.overlayDataUrl,
    },
    {
      id: 'demo-mini-easel',
      label: 'Wooden Mini Easel',
      box: [856, 74, 1000, 286],
      source: 'demo',
      category: 'prop',
    },
    {
      id: 'demo-scrunchie',
      label: 'White Scrunchie Bracelet',
      box: [662, 686, 740, 798],
      source: 'demo',
      category: 'accessory',
      rawMaskDataUrl: scrunchieMask.rawMaskDataUrl,
      maskDataUrl: scrunchieMask.overlayDataUrl,
    },
    {
      id: 'demo-gold-ring',
      label: 'Gold Ring',
      box: [648, 518, 684, 562],
      source: 'demo',
      category: 'accessory',
    },
    {
      id: 'demo-pearl-earring',
      label: 'Pearl Earring',
      box: [216, 742, 254, 782],
      source: 'demo',
      category: 'accessory',
    },
  ];

  return {
    dataUrl: demoStudioUrl,
    width: 682,
    height: 1024,
    objects,
  };
}
