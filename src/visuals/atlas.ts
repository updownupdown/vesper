/**
 * Vesper v2 Topographic Harmonic Atlas Canvas Renderer (High-Res Cartography Mockup Fidelity).
 *
 * Paints the atmospheric nocturnal sound cartography:
 *  - Deep charcoal-indigo topographic elevation contours across the whole terrain
 *  - Soft watercolor biome nebulae for all 8 Anchor Soundworlds
 *  - Fine survey grid lines with crisp cartographic `+` crosshairs
 *  - Whisper-thin organic elevation rings wrapping each world
 */
import { mulberry32, type Rgb } from '../audio/core/model';
import { ATLAS_HEIGHT, ATLAS_WIDTH, WORLDS } from '../audio/core/worlds';

export interface AtlasTransform {
  scale: number;
  offX: number;
  offY: number;
  w: number;
  h: number;
}

export function fitAtlas(w: number, h: number, padX = 24, topPad = 24, bottomPad = 24): AtlasTransform {
  const usableW = Math.max(120, w - padX * 2);
  const usableH = Math.max(140, h - topPad - bottomPad);
  const scale = Math.min(usableW / ATLAS_WIDTH, usableH / ATLAS_HEIGHT);
  const offX = (w - ATLAS_WIDTH * scale) * 0.5;
  const offY = topPad + (usableH - ATLAS_HEIGHT * scale) * 0.5;
  return { scale, offX, offY, w, h };
}

export const toScreenX = (t: AtlasTransform, ax: number): number => t.offX + ax * t.scale;
export const toScreenY = (t: AtlasTransform, ay: number): number => t.offY + ay * t.scale;
export const toAtlasX = (t: AtlasTransform, sx: number): number => (sx - t.offX) / t.scale;
export const toAtlasY = (t: AtlasTransform, sy: number): number => (sy - t.offY) / t.scale;

const rgb = (c: Rgb, a = 1): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export function paintAtlasGround(canvas: HTMLCanvasElement, t: AtlasTransform): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(t.w * dpr);
  canvas.height = Math.round(t.h * dpr);
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Deep nocturnal cartographic indigo ground
  const bg = c.createRadialGradient(t.w * 0.5, t.h * 0.44, 30, t.w * 0.5, t.h * 0.5, Math.max(t.w, t.h) * 0.8);
  bg.addColorStop(0, '#131a28');
  bg.addColorStop(1, '#090d16');
  c.fillStyle = bg;
  c.fillRect(0, 0, t.w, t.h);

  // 2. Fine cartographic survey grid + `+` crosshairs (matching harmonic_atlas_map_desktop!)
  const gridStep = Math.max(54, 150 * t.scale);
  c.strokeStyle = 'rgba(182,198,224,0.045)';
  c.lineWidth = 1;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let gx = (t.offX % gridStep); gx < t.w; gx += gridStep) {
    if (gx > 8) {
      xs.push(gx);
      c.beginPath();
      c.moveTo(gx, 0);
      c.lineTo(gx, t.h);
      c.stroke();
    }
  }
  for (let gy = (t.offY % gridStep); gy < t.h; gy += gridStep) {
    if (gy > 8) {
      ys.push(gy);
      c.beginPath();
      c.moveTo(0, gy);
      c.lineTo(t.w, gy);
      c.stroke();
    }
  }
  c.strokeStyle = 'rgba(205,218,238,0.14)';
  c.lineWidth = 1;
  for (const gx of xs) {
    for (const gy of ys) {
      c.beginPath();
      c.moveTo(gx - 3.5, gy);
      c.lineTo(gx + 3.5, gy);
      c.moveTo(gx, gy - 3.5);
      c.lineTo(gx, gy + 3.5);
      c.stroke();
    }
  }

  // 3. Soft Watercolor Biome Nebulae + Layered Organic Elevation Contour Lines
  for (const w of WORLDS) {
    const cx = toScreenX(t, w.x);
    const cy = toScreenY(t, w.y);
    const rad = 180 * t.scale;

    const nebula = c.createRadialGradient(cx, cy, rad * 0.06, cx, cy, rad);
    nebula.addColorStop(0, rgb(w.palette.glow, 0.28));
    nebula.addColorStop(0.45, rgb(w.palette.glow, 0.11));
    nebula.addColorStop(1, rgb(w.palette.glow, 0));
    c.fillStyle = nebula;
    c.beginPath();
    c.arc(cx, cy, rad, 0, Math.PI * 2);
    c.fill();

    // 7 organic warped elevation contour rings per biome
    const seed = w.x * 13 + w.y * 7;
    for (let ring = 1; ring <= 7; ring++) {
      const rBase = (18 + ring * 21) * t.scale;
      c.strokeStyle = rgb(w.palette.glow, Math.max(0.035, 0.21 - ring * 0.024));
      c.lineWidth = ring === 1 ? 1.05 : 0.8;
      c.beginPath();
      const steps = 54;
      for (let i = 0; i <= steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const wobble =
          1 +
          0.13 * Math.sin(ang * 2 + seed) +
          0.08 * Math.cos(ang * 3 - seed * 0.5) +
          0.045 * Math.sin(ang * 5 + ring * 0.7);
        const rx = cx + Math.cos(ang) * rBase * wobble * 1.14;
        const ry = cy + Math.sin(ang) * rBase * wobble * 0.88;
        if (i === 0) c.moveTo(rx, ry);
        else c.lineTo(rx, ry);
      }
      c.closePath();
      c.stroke();
    }
  }

  // 4. Subtle archival paper grain
  const rnd = mulberry32(31337);
  c.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 620; i++) {
    c.fillRect(rnd() * t.w, rnd() * t.h, 1, 1);
  }
}
