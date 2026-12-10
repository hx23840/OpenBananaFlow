import type { DetectedObject } from '../types/editor';
import demoStudioUrl from '../assets/demo-studio.jpg';

export interface DemoAsset {
  dataUrl: string;
  width: number;
  height: number;
  objects: DetectedObject[];
}

export function createDemoAsset(): DemoAsset {
  // Editorial fashion studio portrait (682x1024)
  // Sorted largest-area-first so smaller details (Pearl Earring, Gold Ring, Scrunchie) sit on top in DOM z-order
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
      id: 'demo-polka-top',
      label: 'Red Polka-Dot Top',
      box: [328, 498, 725, 862],
      source: 'demo',
      category: 'garment',
    },
    {
      id: 'demo-sketchbook',
      label: 'Sketchbook & Pen',
      box: [534, 24, 734, 695],
      source: 'demo',
      category: 'prop',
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
