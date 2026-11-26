import * as THREE from 'three';
import { RoadType, ZoneType } from '../../types/game';
import { ZONE_INFO } from '../catalog';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

let cachedPaperGrain: THREE.CanvasTexture | null = null;
let cachedTerrainPaper: THREE.CanvasTexture | null = null;
let cachedWaterTex: THREE.CanvasTexture | null = null;
const roadTextureCache = new Map<string, THREE.CanvasTexture>();
const roundaboutTextureCache = new Map<number, THREE.CanvasTexture>();
const railTextureCache = new Map<string, THREE.CanvasTexture>();
const zoneTextureCache = new Map<ZoneType, THREE.CanvasTexture>();

/**
 * Subtle warm colored-pencil crosshatch & paper tooth texture used across buildings & props.
 */
export function getPaperGrainTexture(): THREE.CanvasTexture {
  if (cachedPaperGrain) return cachedPaperGrain;
  const size = 256;
  const [canvas, ctx] = createCanvas(size, size);

  ctx.fillStyle = '#faf6ee';
  ctx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const alpha = 0.025 + rand() * 0.045;
    ctx.fillStyle = rand() > 0.5 ? `rgba(72, 54, 38, ${alpha})` : `rgba(255, 250, 240, ${alpha})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  ctx.lineWidth = 0.9;
  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 10 + rand() * 24;
    const angle = -Math.PI / 4 + (rand() - 0.5) * 0.25;
    ctx.strokeStyle = `rgba(65, 48, 34, ${0.035 + rand() * 0.045})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPaperGrain = tex;
  return tex;
}

/**
 * Hand-drawn watercolor + colored pencil terrain texture (organic mossy blotches,
 * subtle grass tufts, and pencil crosshatching — matching the reference image).
 */
export function getTerrainSketchTexture(): THREE.CanvasTexture {
  if (cachedTerrainPaper) return cachedTerrainPaper;
  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);

  ctx.fillStyle = '#f5f2ea';
  ctx.fillRect(0, 0, size, size);

  let seed = 7731;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Organic watercolor / colored-pencil tonal blotches (wrapped for seamless tiling)
  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 48;
    const dark = rand() > 0.45;
    const col = dark ? 'rgba(110, 128, 76, 0.08)' : 'rgba(255, 250, 228, 0.11)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const grad = ctx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, r);
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine colored-pencil crosshatching strokes
  ctx.lineWidth = 1;
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 18;
    const angle = -Math.PI / 5 + (rand() - 0.5) * 0.4;
    ctx.strokeStyle = rand() > 0.4 ? 'rgba(60, 52, 34, 0.055)' : 'rgba(255, 252, 240, 0.06)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Tiny hand-drawn grass blade ticks
  ctx.strokeStyle = 'rgba(46, 58, 30, 0.14)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 2, y - 4);
    ctx.moveTo(x + 2, y);
    ctx.lineTo(x + 3, y - 5);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedTerrainPaper = tex;
  return tex;
}

/**
 * Hand-drawn pencil water ripple texture.
 */
export function getWaterSketchTexture(): THREE.CanvasTexture {
  if (cachedWaterTex) return cachedWaterTex;
  const size = 256;
  const [canvas, ctx] = createCanvas(size, size);

  ctx.fillStyle = '#e7f4f7';
  ctx.fillRect(0, 0, size, size);

  let seed = 9187;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  ctx.lineWidth = 1.6;
  for (let i = 0; i < 72; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 14 + rand() * 28;
    ctx.strokeStyle = rand() > 0.35 ? 'rgba(255, 255, 255, 0.32)' : 'rgba(38, 78, 94, 0.18)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.5, y - 3, x + w, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWaterTex = tex;
  return tex;
}

/**
 * Hand-drawn zone tile overlay texture (cross-hatched colored pencil border).
 */
export function getZoneTexture(zone: ZoneType): THREE.CanvasTexture {
  const existing = zoneTextureCache.get(zone);
  if (existing) return existing;

  const size = 128;
  const [canvas, ctx] = createCanvas(size, size);
  const color = ZONE_INFO[zone].color;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = color + '44';
  ctx.fillRect(6, 6, size - 12, size - 12);

  ctx.strokeStyle = color + 'aa';
  ctx.lineWidth = 3;
  for (let i = -size; i < size * 2; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 8);
    ctx.lineTo(i - size + 16, size - 8);
    ctx.stroke();
  }

  ctx.strokeStyle = '#2d241c';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, size - 12, size - 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  zoneTextureCache.set(zone, tex);
  return tex;
}

/**
 * Generates crisp hand-drawn road tiles matching the reference screenshot:
 * grey-sepia asphalt, warm sidewalks, crisp ink curbs, dashed lane markings,
 * amber-gold & white zebra crosswalks at intersections, and green medians.
 */
export function getRoadTexture(
  roadType: RoadType,
  mask: number,
  isBridge: boolean,
): THREE.CanvasTexture {
  const key = `${roadType}:${mask}:${isBridge ? 1 : 0}`;
  const cached = roadTextureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const half = size / 2;
  const [canvas, ctx] = createCanvas(size, size);

  const hasN = (mask & 1) !== 0;
  const hasE = (mask & 2) !== 0;
  const hasS = (mask & 4) !== 0;
  const hasW = (mask & 8) !== 0;
  const count = (hasN ? 1 : 0) + (hasE ? 1 : 0) + (hasS ? 1 : 0) + (hasW ? 1 : 0);

  if (isBridge) {
    ctx.fillStyle = '#cbb089';
  } else if (roadType === 'kampung') {
    ctx.fillStyle = '#cfc4ab';
  } else {
    ctx.fillStyle = '#ddd4c2';
  }
  ctx.fillRect(0, 0, size, size);

  const roadW =
    roadType === 'kampung' ? 62 : roadType === 'kota' ? 78 : roadType === 'protokol' ? 92 : 98;
  const rHalf = roadW / 2;

  const asphaltColor =
    roadType === 'kampung' ? '#7d7770' : roadType === 'highway' ? '#68635d' : '#6f6a64';

  // Crisp ink border along curbs
  ctx.fillStyle = '#2d241c';
  const curbPad = 4;
  ctx.fillRect(half - rHalf - curbPad, half - rHalf - curbPad, roadW + curbPad * 2, roadW + curbPad * 2);
  if (hasN) ctx.fillRect(half - rHalf - curbPad, 0, roadW + curbPad * 2, half + rHalf + curbPad);
  if (hasS) ctx.fillRect(half - rHalf - curbPad, half - rHalf - curbPad, roadW + curbPad * 2, half + rHalf + curbPad);
  if (hasW) ctx.fillRect(0, half - rHalf - curbPad, half + rHalf + curbPad, roadW + curbPad * 2);
  if (hasE) ctx.fillRect(half - rHalf - curbPad, half - rHalf - curbPad, half + rHalf + curbPad, roadW + curbPad * 2);

  // Asphalt fill
  ctx.fillStyle = asphaltColor;
  ctx.fillRect(half - rHalf, half - rHalf, roadW, roadW);
  if (hasN) ctx.fillRect(half - rHalf, 0, roadW, half + rHalf);
  if (hasS) ctx.fillRect(half - rHalf, half - rHalf, roadW, half + rHalf);
  if (hasW) ctx.fillRect(0, half - rHalf, half + rHalf, roadW);
  if (hasE) ctx.fillRect(half - rHalf, half - rHalf, half + rHalf, roadW);

  // Subtle colored-pencil grain on asphalt
  ctx.fillStyle = 'rgba(255,248,235,0.07)';
  for (let i = 0; i < 65; i++) {
    const px = ((i * 53) % 120) + 4;
    const py = ((i * 97) % 120) + 4;
    ctx.fillRect(px, py, 3, 2);
  }

  const isIntersection = count >= 3;
  const showDashed = roadType !== 'kampung';

  if (showDashed) {
    ctx.strokeStyle = roadType === 'highway' ? '#f5eedc' : '#f4eedf';
    ctx.lineWidth = roadType === 'protokol' || roadType === 'highway' ? 3.5 : 3;
    ctx.setLineDash([10, 9]);

    if (hasN) {
      ctx.beginPath();
      ctx.moveTo(half, 0);
      ctx.lineTo(half, isIntersection ? half - rHalf : half);
      ctx.stroke();
    }
    if (hasS) {
      ctx.beginPath();
      ctx.moveTo(half, isIntersection ? half + rHalf : half);
      ctx.lineTo(half, size);
      ctx.stroke();
    }
    if (hasW) {
      ctx.beginPath();
      ctx.moveTo(0, half);
      ctx.lineTo(isIntersection ? half - rHalf : half, half);
      ctx.stroke();
    }
    if (hasE) {
      ctx.beginPath();
      ctx.moveTo(isIntersection ? half + rHalf : half, half);
      ctx.lineTo(size, half);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Median strip for straight Jalan Protokol / Highway (like reference image!)
  if ((roadType === 'protokol' || roadType === 'highway') && count === 2) {
    const straightNS = hasN && hasS;
    const straightEW = hasE && hasW;
    if (straightNS || straightEW) {
      ctx.fillStyle = '#73a65d';
      ctx.strokeStyle = '#2d241c';
      ctx.lineWidth = 2;
      if (straightNS) {
        ctx.fillRect(half - 4, 0, 8, size);
        ctx.strokeRect(half - 4, -2, 8, size + 4);
      } else {
        ctx.fillRect(0, half - 4, size, 8);
        ctx.strokeRect(-2, half - 4, size + 4, 8);
      }
    }
  }

  // Amber-gold & cream Zebra Crosswalks at intersections (just like reference screenshot!)
  if (isIntersection && roadType !== 'kampung') {
    ctx.fillStyle = '#e7bd58';
    const drawZebraH = (yPos: number) => {
      for (let x = half - rHalf + 6; x < half + rHalf - 6; x += 11) {
        ctx.fillRect(x, yPos, 6, 10);
      }
    };
    const drawZebraV = (xPos: number) => {
      for (let y = half - rHalf + 6; y < half + rHalf - 6; y += 11) {
        ctx.fillRect(xPos, y, 10, 6);
      }
    };
    if (hasN) drawZebraH(half - rHalf - 1);
    if (hasS) drawZebraH(half + rHalf - 9);
    if (hasW) drawZebraV(half - rHalf - 1);
    if (hasE) drawZebraV(half + rHalf - 9);
  }

  ctx.strokeStyle = 'rgba(45, 36, 28, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  roadTextureCache.set(key, tex);
  return tex;
}

/**
 * Hand-drawn railway track tile with wooden sleepers, twin steel rails, and ink outlines.
 */
export function getRailTexture(mask: number, overRoad: boolean, isBridge: boolean): THREE.CanvasTexture {
  const key = `${mask}:${overRoad ? 1 : 0}:${isBridge ? 1 : 0}`;
  const cached = railTextureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const half = size / 2;
  const [canvas, ctx] = createCanvas(size, size);

  if (!overRoad) {
    ctx.fillStyle = isBridge ? '#bf9d70' : '#b7ad96';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(43, 34, 26, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, size - 4, size - 4);
  } else {
    ctx.clearRect(0, 0, size, size);
  }

  const hasN = (mask & 1) !== 0;
  const hasE = (mask & 2) !== 0;
  const hasS = (mask & 4) !== 0;
  const hasW = (mask & 8) !== 0;
  const none = mask === 0;

  const drawSleepers = (x0: number, y0: number, x1: number, y1: number, horiz: boolean) => {
    ctx.fillStyle = '#6f4e32';
    ctx.strokeStyle = '#261e16';
    ctx.lineWidth = 1.5;
    if (horiz) {
      for (let x = Math.min(x0, x1) + 6; x <= Math.max(x0, x1) - 6; x += 14) {
        ctx.fillRect(x - 3, half - 18, 6, 36);
        ctx.strokeRect(x - 3, half - 18, 6, 36);
      }
    } else {
      for (let y = Math.min(y0, y1) + 6; y <= Math.max(y0, y1) - 6; y += 14) {
        ctx.fillRect(half - 18, y - 3, 36, 6);
        ctx.strokeRect(half - 18, y - 3, 36, 6);
      }
    }
  };

  if (hasN || none) drawSleepers(half, 0, half, half, false);
  if (hasS || none) drawSleepers(half, half, half, size, false);
  if (hasW) drawSleepers(0, half, half, half, true);
  if (hasE) drawSleepers(half, half, size, half, true);

  // Twin steel rails with ink edge
  const drawRails = (x0: number, y0: number, x1: number, y1: number, horiz: boolean) => {
    const offsets = [-10, 10];
    for (const off of offsets) {
      ctx.strokeStyle = '#261e16';
      ctx.lineWidth = 6;
      ctx.beginPath();
      if (horiz) {
        ctx.moveTo(x0, half + off);
        ctx.lineTo(x1, half + off);
      } else {
        ctx.moveTo(half + off, y0);
        ctx.lineTo(half + off, y1);
      }
      ctx.stroke();

      ctx.strokeStyle = '#d4d0c7';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      if (horiz) {
        ctx.moveTo(x0, half + off);
        ctx.lineTo(x1, half + off);
      } else {
        ctx.moveTo(half + off, y0);
        ctx.lineTo(half + off, y1);
      }
      ctx.stroke();
    }
  };

  if (hasN || none) drawRails(half, 0, half, half + 10, false);
  if (hasS || none) drawRails(half, half - 10, half, size, false);
  if (hasW) drawRails(0, half, half + 10, half, true);
  if (hasE) drawRails(half - 10, half, size, half, true);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  railTextureCache.set(key, tex);
  return tex;
}

const nameBannerCache = new Map<string, THREE.CanvasTexture>();

/**
 * Hand-drawn sketchbook floating banner displaying "BALAI KOTA" and the city name.
 */
export function getCityNameBannerTexture(cityName: string): THREE.CanvasTexture {
  const clean = cityName.trim() || 'Kota Nusantara';
  const cached = nameBannerCache.get(clean);
  if (cached) return cached;

  const w = 512;
  const h = 148;
  const [canvas, ctx] = createCanvas(w, h);

  ctx.clearRect(0, 0, w, h);

  // Drop shadow card
  ctx.fillStyle = 'rgba(43, 34, 26, 0.85)';
  ctx.beginPath();
  ctx.roundRect(18, 18, w - 30, h - 38, 22);
  ctx.fill();

  // Cream paper pill background
  ctx.fillStyle = '#fff9ec';
  ctx.strokeStyle = '#2b221a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(12, 12, w - 30, h - 38, 22);
  ctx.fill();
  ctx.stroke();

  // Top terracotta ribbon tag
  ctx.fillStyle = '#c85c3f';
  ctx.beginPath();
  ctx.roundRect(156, 4, 200, 30, 10);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#fff9ec';
  ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BALAI KOTA', 256, 20);

  // Main city name text
  ctx.fillStyle = '#2b221a';
  const fontSize = clean.length > 18 ? 30 : clean.length > 13 ? 35 : 40;
  ctx.font = `900 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(clean, 253, 76, w - 76);

  // Pointer triangle at bottom
  ctx.fillStyle = '#fff9ec';
  ctx.strokeStyle = '#2b221a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(238, h - 28);
  ctx.lineTo(256, h - 6);
  ctx.lineTo(274, h - 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  nameBannerCache.set(clean, tex);
  return tex;
}

/**
 * Hand-drawn 2x2 Roundabout corner tile textures (0:NW, 1:NE, 2:SW, 3:SE).
 */
export function getRoundaboutCornerTexture(corner: 0 | 1 | 2 | 3): THREE.CanvasTexture {
  const cached = roundaboutTextureCache.get(corner);
  if (cached) return cached;

  const size = 128;
  const [canvas, ctx] = createCanvas(size, size);

  ctx.fillStyle = '#ddd4c2';
  ctx.fillRect(0, 0, size, size);

  // Center of the 2x2 roundabout lies at one corner of this tile
  const cx = corner === 0 || corner === 2 ? size : 0;
  const cy = corner === 0 || corner === 1 ? size : 0;

  // Outer ink curb arc
  ctx.fillStyle = '#2d241c';
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fill();

  // Road asphalt ring
  ctx.fillStyle = '#6f6a64';
  ctx.beginPath();
  ctx.arc(cx, cy, 112, 0, Math.PI * 2);
  ctx.fill();

  // Dashed circular lane divider
  ctx.strokeStyle = '#f4eedf';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 9]);
  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner park island curb + grass
  ctx.fillStyle = '#2d241c';
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#7ea862';
  ctx.beginPath();
  ctx.arc(cx, cy, 47, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  roundaboutTextureCache.set(corner, tex);
  return tex;
}
