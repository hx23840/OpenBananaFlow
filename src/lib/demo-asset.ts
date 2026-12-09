import type { DetectedObject } from '../types/editor';

export interface DemoAsset {
  dataUrl: string;
  width: number;
  height: number;
  objects: DetectedObject[];
}

export function createDemoAsset(): DemoAsset {
  const width = 1440;
  const height = 860;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return { dataUrl: '', width, height, objects: [] };
  }

  // Editorial warm ivory card backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#F7F3EE');
  bgGrad.addColorStop(1, '#EBE2D8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top editorial banner
  ctx.fillStyle = '#2B221E';
  ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EFFORTLESS STUDIO LOOKBOOK', 58, 92);

  ctx.fillStyle = '#7A685E';
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText('CLICK ANY OBJECT TO RECOLOR · EXTRACT LAYER · PROMPT EDIT', 58, 128);

  // Right accent pill
  ctx.fillStyle = '#F3C6C6';
  ctx.beginPath();
  ctx.roundRect(1088, 56, 294, 54, 27);
  ctx.fill();
  ctx.fillStyle = '#7A2029';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OpenBananaFlow · NB3 →', 1235, 90);

  // Helper to draw studio card
  const drawCard = (
    x: number,
    y: number,
    w: number,
    h: number,
    topColor: string,
    bottomColor: string,
    caption: string
  ) => {
    ctx.save();
    ctx.shadowColor = 'rgba(28, 18, 14, 0.10)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, topColor);
    g.addColorStop(1, bottomColor);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 26);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(40, 32, 28, 0.55)';
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(caption, x + w / 2, y + h + 38);
  };

  // Card 1: Knit Top
  drawCard(58, 178, 308, 580, '#DDE7EE', '#C7D6E1', 'MON · KNIT');
  // Draw stylish long-sleeve top silhouette
  ctx.save();
  ctx.fillStyle = '#F5EFE6';
  ctx.strokeStyle = '#D7CBB8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(155, 290);
  ctx.lineTo(268, 290);
  ctx.lineTo(324, 495);
  ctx.lineTo(286, 512);
  ctx.lineTo(256, 395);
  ctx.lineTo(256, 575);
  ctx.lineTo(168, 575);
  ctx.lineTo(168, 395);
  ctx.lineTo(138, 512);
  ctx.lineTo(100, 495);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Collar shadow
  ctx.fillStyle = '#DDD2C2';
  ctx.beginPath();
  ctx.ellipse(212, 292, 34, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  // Subtle fabric fold highlights
  ctx.strokeStyle = 'rgba(180, 165, 145, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(192, 345);
  ctx.quadraticCurveTo(212, 430, 198, 545);
  ctx.moveTo(234, 345);
  ctx.quadraticCurveTo(222, 435, 232, 545);
  ctx.stroke();
  ctx.restore();

  // Card 2: Hero Crimson Sweater (Center-left)
  drawCard(396, 178, 308, 580, '#EFE4DA', '#DFCBB9', 'WED · HERO');
  ctx.save();
  ctx.fillStyle = '#991B26';
  ctx.strokeStyle = '#6E1119';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(494, 282);
  ctx.lineTo(606, 282);
  ctx.lineTo(664, 510);
  ctx.lineTo(622, 524);
  ctx.lineTo(594, 400);
  ctx.lineTo(594, 595);
  ctx.lineTo(506, 595);
  ctx.lineTo(506, 400);
  ctx.lineTo(478, 524);
  ctx.lineTo(436, 510);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Soft highlight
  const sweaterGrad = ctx.createLinearGradient(490, 290, 610, 590);
  sweaterGrad.addColorStop(0, 'rgba(255,255,255,0.18)');
  sweaterGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
  sweaterGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sweaterGrad;
  ctx.fill();
  ctx.restore();

  // Card 3: Ceramic Mug
  drawCard(734, 178, 308, 580, '#E3E9E2', '#CBD7C9', 'FRI · CERAMIC');
  ctx.save();
  // Table shadow
  ctx.fillStyle = 'rgba(40, 52, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(886, 575, 92, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Handle
  ctx.strokeStyle = '#E87A4A';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(954, 466, 42, -Math.PI * 0.48, Math.PI * 0.48);
  ctx.stroke();
  // Mug body
  const mugGrad = ctx.createLinearGradient(812, 370, 956, 560);
  mugGrad.addColorStop(0, '#F59769');
  mugGrad.addColorStop(0.55, '#E36B39');
  mugGrad.addColorStop(1, '#B84B21');
  ctx.fillStyle = mugGrad;
  ctx.beginPath();
  ctx.roundRect(810, 368, 146, 198, [16, 16, 42, 42]);
  ctx.fill();
  // Rim
  ctx.fillStyle = '#FCE6D8';
  ctx.beginPath();
  ctx.ellipse(883, 372, 71, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4B2E1E';
  ctx.beginPath();
  ctx.ellipse(883, 375, 58, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Card 4: Studio Tote Bag
  drawCard(1072, 178, 310, 580, '#E6E2EE', '#D1C9DF', 'SUN · TOTE');
  ctx.save();
  // Shadow
  ctx.fillStyle = 'rgba(35, 28, 55, 0.15)';
  ctx.beginPath();
  ctx.ellipse(1227, 610, 102, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Straps
  ctx.strokeStyle = '#2B3A67';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1180, 392);
  ctx.bezierCurveTo(1180, 290, 1274, 290, 1274, 392);
  ctx.stroke();
  // Bag body
  const bagGrad = ctx.createLinearGradient(1132, 385, 1322, 600);
  bagGrad.addColorStop(0, '#405694');
  bagGrad.addColorStop(1, '#233159');
  ctx.fillStyle = bagGrad;
  ctx.beginPath();
  ctx.roundRect(1132, 388, 190, 212, [14, 14, 30, 30]);
  ctx.fill();
  // Front pocket stitch
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(1176, 456, 102, 92);
  ctx.setLineDash([]);
  ctx.restore();

  const objects: DetectedObject[] = [
    {
      id: 'demo-top',
      label: 'Cream Top',
      box: [315, 65, 685, 232],
      source: 'demo',
    },
    {
      id: 'demo-sweater',
      label: 'Red Sweater',
      box: [305, 296, 705, 468],
      source: 'demo',
    },
    {
      id: 'demo-mug',
      label: 'Ceramic Mug',
      box: [405, 555, 680, 695],
      source: 'demo',
    },
    {
      id: 'demo-tote',
      label: 'Tote Bag',
      box: [345, 780, 712, 924],
      source: 'demo',
    },
    {
      id: 'demo-headline',
      label: 'Headline',
      box: [46, 36, 162, 540],
      source: 'demo',
    },
  ];

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width,
    height,
    objects,
  };
}
