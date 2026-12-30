/**
 * Round-3 Upgraded Nocturnal Landscape Renderer.
 *
 * Implements every detail of our high-res desktop & mobile mockups:
 *  - Pre-baked 128x128 monochrome linen paper grain tile (eliminates 8-bit sky banding!)
 *  - Volumetric soft moon corona + lunar phase reflecting harmonic distance + orbiting pitch constellation
 *  - 4 layered silhouetted voice-leading hills with valley mist strata & biome landmarks
 *    (chapels, cottages with warm radial lantern window halos, willows, pines, ruins, moonlit water pools)
 *  - Luminous voice-leading hill crests, cyan-silver 4-3 / 9-8 suspension arcs, golden cadence moonbeams
 *  - Sleek frosted circular instrument badges along the playhead pulsing with live voice amplitude
 *  - Subtle 3-curve emotional arc (Density / Tension / Intimacy) along the bottom horizon
 */
import { chordAtTime, stopAtTime } from '../audio/core/composer';
import {
  clamp,
  lerp,
  mod,
  mulberry32,
  noteName,
  type ComposedEvening,
  type Rgb,
  type VoiceKey,
  type WorldProfile,
} from '../audio/core/model';
import { VOICE_KEYS, VOICE_META } from '../audio/core/worlds';

let grainTile: HTMLCanvasElement | null = null;

function getGrainTile(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (grainTile) return grainTile;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(128, 128);
  const rnd = mulberry32(7777);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (rnd() * 255) | 0;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 10; // subtle ~4% linen paper grain
  }
  ctx.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

const rgb = (c: Rgb, a = 1): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function hash(n: number, salt: number): number {
  const s = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export interface LandscapeRenderOpts {
  evening: ComposedEvening;
  curSec: number;
  liveClock: number;
  voiceLevels: Record<VoiceKey, number>;
  loopRange?: { startSec: number; endSec: number } | null;
  compact?: boolean;
}

export function playheadXOf(width: number): number {
  return Math.round(width < 640 ? width * 0.26 : Math.min(width * 0.26, 320));
}

export function pxPerSecOf(width: number, totalSec: number): number {
  const visibleSec = width < 640 ? 32 : Math.max(42, Math.min(64, totalSec * 0.45));
  return width / visibleSec;
}

function drawLandmark(
  c: CanvasRenderingContext2D,
  kind: WorldProfile['flora'][number],
  x: number,
  y: number,
  z: number,
  hillCol: Rgb,
  glowCol: Rgb,
  seed: number,
  moonX: number,
): void {
  c.fillStyle = rgb(hillCol);
  switch (kind) {
    case 'chapel': {
      c.fillRect(x - 10 * z, y - 16 * z, 20 * z, 20 * z);
      c.beginPath();
      c.moveTo(x - 12 * z, y - 16 * z);
      c.lineTo(x, y - 27 * z);
      c.lineTo(x + 12 * z, y - 16 * z);
      c.fill();
      c.fillRect(x + 3 * z, y - 35 * z, 6 * z, 20 * z);
      c.beginPath();
      c.moveTo(x + 2 * z, y - 35 * z);
      c.lineTo(x + 6 * z, y - 43 * z);
      c.lineTo(x + 10 * z, y - 35 * z);
      c.fill();
      // Tiny cross finial
      c.strokeStyle = rgb(hillCol);
      c.lineWidth = Math.max(1, 1.2 * z);
      c.beginPath();
      c.moveTo(x + 6 * z, y - 43 * z);
      c.lineTo(x + 6 * z, y - 48 * z);
      c.moveTo(x + 4 * z, y - 46 * z);
      c.lineTo(x + 8 * z, y - 46 * z);
      c.stroke();
      break;
    }
    case 'cottage': {
      c.fillRect(x - 12 * z, y - 14 * z, 24 * z, 18 * z);
      c.beginPath();
      c.moveTo(x - 14 * z, y - 14 * z);
      c.lineTo(x, y - 24 * z);
      c.lineTo(x + 14 * z, y - 14 * z);
      c.fill();
      // Warm glowing amber lantern window halo!
      const wx = x + (seed > 0.5 ? 2 : -3) * z;
      const wy = y - 6.5 * z;
      const wg = c.createRadialGradient(wx, wy, 1, wx, wy, 18 * z);
      wg.addColorStop(0, rgb(glowCol, 0.78));
      wg.addColorStop(0.45, rgb(glowCol, 0.22));
      wg.addColorStop(1, rgb(glowCol, 0));
      c.fillStyle = wg;
      c.beginPath();
      c.arc(wx, wy, 18 * z, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff0cb';
      c.fillRect(wx - 2.2 * z, wy - 3.2 * z, 4.4 * z, 6.4 * z);
      break;
    }
    case 'cypress': {
      const h = (20 + seed * 14) * z;
      const w = h * 0.14;
      c.beginPath();
      c.moveTo(x - w * 0.5, y + 3 * z);
      c.bezierCurveTo(x - w * 1.4, y - h * 0.35, x - w * 0.7, y - h * 0.78, x, y - h);
      c.bezierCurveTo(x + w * 0.7, y - h * 0.78, x + w * 1.4, y - h * 0.35, x + w * 0.5, y + 3 * z);
      c.fill();
      break;
    }
    case 'pine': {
      const h = (18 + seed * 14) * z;
      c.beginPath();
      c.moveTo(x - 6 * z, y + 3 * z);
      c.lineTo(x, y - h);
      c.lineTo(x + 6 * z, y + 3 * z);
      c.fill();
      break;
    }
    case 'willow': {
      const h = (18 + seed * 6) * z;
      c.fillRect(x - 1.4 * z, y - h * 0.7, 2.8 * z, h * 0.8);
      c.beginPath();
      c.ellipse(x, y - h * 0.72, 10 * z, 6.5 * z, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgb(hillCol);
      c.lineWidth = Math.max(0.9, 1.1 * z);
      for (let i = -3; i <= 3; i++) {
        c.beginPath();
        c.moveTo(x + i * 2.7 * z, y - h * 0.66);
        c.quadraticCurveTo(x + i * 3.1 * z, y - h * 0.3, x + i * 2.8 * z, y - 1 * z);
        c.stroke();
      }
      break;
    }
    case 'oak': {
      const h = (15 + seed * 6) * z;
      c.fillRect(x - 1.6 * z, y - h * 0.65, 3.2 * z, h * 0.8);
      c.beginPath();
      c.arc(x - 5 * z, y - h * 0.72, 6.5 * z, 0, Math.PI * 2);
      c.arc(x + 5 * z, y - h * 0.7, 6 * z, 0, Math.PI * 2);
      c.arc(x, y - h * 0.92, 7.5 * z, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'ruin': {
      // Stone abbey ruin arch with cut-out window
      c.fillRect(x - 10 * z, y - 20 * z, 4 * z, 24 * z);
      c.fillRect(x + 6 * z, y - 18 * z, 4 * z, 22 * z);
      c.beginPath();
      c.arc(x, y - 14 * z, 8 * z, Math.PI, Math.PI * 2);
      c.lineWidth = 3.2 * z;
      c.strokeStyle = rgb(hillCol);
      c.stroke();
      break;
    }
    case 'stones': {
      c.fillRect(x - 9 * z, y - 12 * z, 3.2 * z, 15 * z);
      c.fillRect(x + 3 * z, y - 15 * z, 3.6 * z, 18 * z);
      break;
    }
    case 'pool': {
      // Shimmering moonlit water pool on the lower slope!
      const py = y + 14 * z;
      const pw = (22 + seed * 14) * z;
      const ph = pw * 0.16;
      const nearMoon = Math.exp(-Math.pow((x - moonX) / 260, 2));
      const pg = c.createRadialGradient(x, py, 2, x, py, pw);
      pg.addColorStop(0, rgb(glowCol, 0.24 + 0.34 * nearMoon));
      pg.addColorStop(0.65, rgb(glowCol, 0.12));
      pg.addColorStop(1, rgb(glowCol, 0));
      c.fillStyle = pg;
      c.beginPath();
      c.ellipse(x, py, pw, ph, 0, 0, Math.PI * 2);
      c.fill();
      // Crisp silver shimmer lines on water
      c.fillStyle = rgb(glowCol, 0.35 + 0.35 * nearMoon);
      c.fillRect(x - pw * 0.32, py - 0.8 * z, pw * 0.64, 1.3 * z);
      c.fillRect(x - pw * 0.18, py + 2 * z, pw * 0.36, 1.0 * z);
      break;
    }
  }
}

export function renderLandscape(canvas: HTMLCanvasElement, opts: LandscapeRenderOpts): void {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  // Cap DPR at 2 for silky battery-friendly rendering on 3x OLED phones!
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);

  const { evening, curSec, liveClock, voiceLevels, loopRange, compact } = opts;
  const curChord = chordAtTime(evening, curSec);
  const curStop = stopAtTime(evening, curSec);
  const pal = curStop.palette;
  const tension = curChord?.tension ?? 0.18;
  const density = curChord?.density ?? 0.28;
  const away = curChord?.away ?? 0;

  const nowX = playheadXOf(w);
  const pxPerSec = pxPerSecOf(w, evening.totalSec);

  // 1. Nocturnal Sky Gradient + Tension Atmospheric Horizon Scattering
  const sky = c.createLinearGradient(0, 0, 0, h * 0.82);
  sky.addColorStop(0, rgb(pal.skyTop));
  sky.addColorStop(0.56, rgb(pal.skyBot));
  sky.addColorStop(1, rgb(pal.glow, 0.22 + 0.16 * tension));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // Subtle nocturnal starfield
  const starCount = compact ? 18 : Math.min(68, Math.round((w * h) / 7200));
  c.fillStyle = '#f6f2e9';
  for (let i = 0; i < starCount; i++) {
    const sx = hash(i, 1) * w;
    const sy = Math.pow(hash(i, 2), 1.35) * h * 0.46;
    const big = i % 9 === 0;
    const tw = big ? 0.55 + 0.45 * Math.sin(liveClock * (0.55 + hash(i, 4)) + i) : 0.3 + 0.55 * hash(i, 3);
    c.globalAlpha = tw * (1 - sy / (h * 0.52)) * 0.78;
    c.beginPath();
    c.arc(sx, sy, big ? 1.35 : 0.85, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  // 2. Volumetric Soft Moon Corona + Lunar Harmonic Phase + Pitch Constellation
  const moonX = compact ? w * 0.5 : nowX + Math.min(115, w * 0.12);
  const moonY = h * (compact ? 0.28 : 0.21);
  const moonR = compact ? Math.max(8, h * 0.11) : Math.max(15, Math.min(26, h * 0.058));

  const corona = c.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 4.5);
  corona.addColorStop(0, rgb(pal.glow, 0.26 + 0.14 * density));
  corona.addColorStop(0.42, rgb(pal.glow, 0.08));
  corona.addColorStop(1, rgb(pal.glow, 0));
  c.fillStyle = corona;
  c.beginPath();
  c.arc(moonX, moonY, moonR * 4.5, 0, Math.PI * 2);
  c.fill();

  // Moon disc & phase shadow (fuller on home tonic, crescent further away)
  c.save();
  c.translate(moonX, moonY);
  c.rotate(-0.3);
  c.fillStyle = 'rgba(255,250,240,0.11)';
  c.beginPath();
  c.arc(0, 0, moonR, 0, Math.PI * 2);
  c.fill();
  const lit = clamp(1 - away * 0.13 - tension * 0.14, 0.22, 1.0);
  c.fillStyle = rgb(pal.glow, 0.95);
  c.beginPath();
  c.arc(0, 0, moonR, -Math.PI / 2, Math.PI / 2);
  c.ellipse(0, 0, moonR * Math.abs(2 * lit - 1), moonR, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5);
  c.fill();
  c.restore();

  // Orbiting 12-pitch constellation around the moon (full view only)
  if (!compact && curChord) {
    const orbitR = moonR * 2.15;
    c.strokeStyle = 'rgba(248,244,234,0.13)';
    c.lineWidth = 0.85;
    c.beginPath();
    c.arc(moonX, moonY, orbitR, 0, Math.PI * 2);
    c.stroke();

    // Elliptical decorative secondary orbit ring (matching mockup aesthetic!)
    c.save();
    c.translate(moonX, moonY);
    c.rotate(-0.22);
    c.strokeStyle = 'rgba(248,244,234,0.09)';
    c.beginPath();
    c.ellipse(0, 0, orbitR * 1.42, orbitR * 0.64, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();

    c.font = '500 12px "Outfit Variable", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const shownPcs = curChord.pcs.slice(0, 4);
    for (const pc of shownPcs) {
      const ang = (pc / 12) * Math.PI * 2 - Math.PI / 2;
      const ox = moonX + Math.cos(ang) * orbitR;
      const oy = moonY + Math.sin(ang) * orbitR;
      const isRoot = pc === mod(curChord.tonic + curChord.root);
      c.fillStyle = isRoot ? rgb(pal.glow, 0.96) : 'rgba(244,239,228,0.86)';
      c.beginPath();
      c.arc(ox, oy, isRoot ? 3.2 : 2.3, 0, Math.PI * 2);
      c.fill();

      const lx = moonX + Math.cos(ang) * (orbitR + 14);
      const ly = moonY + Math.sin(ang) * (orbitR + 14);
      c.fillStyle = isRoot ? '#f7ddb0' : 'rgba(235,230,220,0.82)';
      c.fillText(noteName(pc, curChord.tonic, curChord.modeKey), lx, ly);
    }
  }

  // Smooth voice height interpolation across chords (prevents harsh step-cliffs!)
  const smoothVoiceY = (k: number, t: number): number => {
    const ch = chordAtTime(evening, clamp(t, 0, evening.totalSec));
    if (!ch) return h * 0.7;
    let midi = ch.voicing[k];
    // Smooth 1.2s glide across chord boundary
    const nextCh = evening.chords[ch.index + 1];
    if (nextCh) {
      const remain = ch.at + ch.dur - t;
      if (remain < 1.1 && remain >= 0) {
        const u = 1 - remain / 1.1;
        midi = lerp(midi, nextCh.voicing[k], u * u * (3 - 2 * u));
      }
    }
    const swell = 0.75 * Math.sin(t * (0.24 + k * 0.07) + k * 2.1);
    const norm = clamp((midi + swell - 32) / 48, 0, 1);
    return h * (0.91 - norm * 0.52);
  };

  // Highlight Loop-on-Tap Theory Companion window if active
  if (!compact && loopRange) {
    const lx0 = nowX + (loopRange.startSec - curSec) * pxPerSec;
    const lx1 = nowX + (loopRange.endSec - curSec) * pxPerSec;
    c.fillStyle = rgb(pal.glow, 0.08);
    c.fillRect(lx0, 0, Math.max(4, lx1 - lx0), h);
  }

  // 3. Four Layered Silhouetted Voice-Leading Hills + Valley Mist + Biome Landmarks
  const crestCols: Rgb[] = [
    [136, 214, 198],
    [206, 186, 236],
    [242, 216, 168],
    [246, 242, 234],
  ];
  const stepX = w > 900 ? 8 : 6;
  const zScale = compact ? 0.48 : clamp(h / 430, 0.72, 1.15);

  for (let k = 3; k >= 0; k--) {
    const pts: Array<[number, number]> = [];
    c.beginPath();
    c.moveTo(-stepX, h + 2);
    for (let x = -stepX; x <= w + stepX; x += stepX) {
      const t = curSec + (x - nowX) / pxPerSec;
      const y = smoothVoiceY(k, t);
      pts.push([x, y]);
      c.lineTo(x, y);
    }
    c.lineTo(w + stepX, h + 2);
    c.closePath();
    c.fillStyle = rgb(pal.hills[k]);
    c.fill();

    // Soft valley mist strata separating each ridge
    const mistY = h * (0.50 + (3 - k) * 0.095);
    const mist = c.createLinearGradient(0, mistY - 28, 0, mistY + 34);
    mist.addColorStop(0, rgb(pal.glow, 0));
    mist.addColorStop(0.5, rgb(pal.glow, 0.055 + 0.03 * density));
    mist.addColorStop(1, rgb(pal.glow, 0));
    c.fillStyle = mist;
    c.fillRect(0, mistY - 28, w, 62);

    // Procedural biome landmarks standing along ridges k = 2, 1, 0
    if (k <= 2 && (!compact || k === 1)) {
      const landEvery = k === 2 ? 18 : k === 1 ? 15 : 22;
      const firstI = Math.floor((curSec - (nowX + 40) / pxPerSec) / landEvery);
      const lastI = Math.ceil((curSec + (w - nowX + 40) / pxPerSec) / landEvery);
      for (let idx = firstI; idx <= lastI; idx++) {
        const tt = idx * landEvery + hash(idx, 10 + k) * landEvery * 0.45;
        if (tt < 0 || tt > evening.totalSec) continue;
        const x = nowX + (tt - curSec) * pxPerSec;
        if (x < -40 || x > w + 40) continue;
        const y = smoothVoiceY(k, tt);
        const flora = curStop.flora;
        const pick = flora[Math.abs(idx * 7 + k * 3) % flora.length];
        if (pick === 'pool' && k > 1) continue;
        drawLandmark(c, pick, x, y, zScale * (k === 2 ? 0.72 : k === 1 ? 0.94 : 1.05), pal.hills[k], pal.glow, hash(idx, 30 + k), moonX);
      }
    }

    // Luminous Voice-Leading Ridge Crest (glows brightest at the playhead!)
    const lg = c.createLinearGradient(0, 0, w, 0);
    const pNow = clamp(nowX / w, 0.04, 0.96);
    lg.addColorStop(0, rgb(crestCols[k], 0.16));
    lg.addColorStop(pNow, rgb(crestCols[k], compact ? 0.68 : 0.92));
    lg.addColorStop(Math.min(0.99, pNow + 0.36), rgb(crestCols[k], 0.34));
    lg.addColorStop(1, rgb(crestCols[k], 0.14));
    c.strokeStyle = lg;
    c.lineWidth = compact ? 1.1 : k === 3 ? 1.85 : 1.35;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }

  // 4. Luminous Suspension Tension Arcs & Golden Cadence Moonbeams!
  if (!compact) {
    for (const ch of evening.chords) {
      const x0 = nowX + (ch.at - curSec) * pxPerSec;
      const x1 = nowX + (ch.at + ch.dur - curSec) * pxPerSec;
      if (x1 < -24 || x0 > w + 24) continue;
      const topY = smoothVoiceY(3, ch.at + 0.15);

      if (ch.suspension) {
        const xm = lerp(x0, x1, ch.suspension.resolveAt);
        c.strokeStyle = 'rgba(127,200,214,0.88)';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(x0, topY);
        c.quadraticCurveTo((x0 + xm) * 0.5, topY - 15, xm, topY);
        c.stroke();
        c.fillStyle = '#7fc8d6';
        c.beginPath();
        c.arc(xm, topY, 2.8, 0, Math.PI * 2);
        c.fill();
      }

      if (ch.isArrival || ch.isPivot) {
        const col: Rgb = ch.isPivot ? [196, 156, 224] : [246, 212, 128];
        const beam = c.createLinearGradient(0, topY - 76, 0, topY + 26);
        beam.addColorStop(0, rgb(col, 0));
        beam.addColorStop(0.66, rgb(col, 0.26));
        beam.addColorStop(1, rgb(col, 0));
        c.fillStyle = beam;
        c.fillRect(x0 - 9, topY - 76, 18, 102);

        const bloom = c.createRadialGradient(x0, topY, 1, x0, topY, 13);
        bloom.addColorStop(0, rgb(col, 0.95));
        bloom.addColorStop(1, rgb(col, 0));
        c.fillStyle = bloom;
        c.beginPath();
        c.arc(x0, topY, 13, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 5. Subtle 3-Curve Emotional Arc (Density / Tension / Intimacy) along bottom band
    const bandTop = h - 42;
    const bandH = 28;
    const drawCurve = (getter: (ch: NonNullable<typeof curChord>) => number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = 1.25;
      c.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const t = clamp(curSec + (x - nowX) / pxPerSec, 0, evening.totalSec);
        const ch = chordAtTime(evening, t);
        const val = ch ? getter(ch) : 0.2;
        const y = bandTop + bandH * (1 - val);
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    };
    drawCurve((ch) => ch.density, 'rgba(232,198,128,0.46)');
    drawCurve((ch) => ch.tension, 'rgba(127,200,214,0.58)');
    drawCurve((ch) => ch.intimacy, 'rgba(196,155,212,0.40)');

    // 6. Vertical Ivory Playhead + Frosted Circular Instrument Badges
    const pg = c.createLinearGradient(0, h * 0.06, 0, h * 0.96);
    pg.addColorStop(0, 'rgba(255,250,240,0)');
    pg.addColorStop(0.18, 'rgba(255,250,240,0.85)');
    pg.addColorStop(0.86, 'rgba(255,250,240,0.85)');
    pg.addColorStop(1, 'rgba(255,250,240,0)');
    c.strokeStyle = pg;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(nowX, h * 0.06);
    c.lineTo(nowX, h * 0.96);
    c.stroke();

    // Pick top 4 active instruments in this stop to label the 4 voice ridges
    const activeVoices = [...VOICE_KEYS]
      .filter((k) => curStop.mix[k] > 0.08)
      .sort((a, b) => curStop.mix[b] - curStop.mix[a])
      .slice(0, 4);
    while (activeVoices.length < 4) activeVoices.push('sub');
    const ridgeVoices = [...activeVoices].reverse(); // bottom (0) -> top (3)

    const ys = [0, 1, 2, 3].map((k) => smoothVoiceY(k, curSec));
    for (let pass = 0; pass < 7; pass++) {
      for (let i = 0; i < 3; i++) {
        const gap = 28 - (ys[i] - ys[i + 1]);
        if (gap > 0) {
          ys[i] += gap * 0.5;
          ys[i + 1] -= gap * 0.5;
        }
      }
    }

    c.font = '500 12px "Outfit Variable", system-ui, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    for (let k = 0; k < 4; k++) {
      const y = ys[k];
      const vk = ridgeVoices[k];
      const liveAmp = voiceLevels[vk] ?? 0;
      const meta = VOICE_META[vk];

      // Glowing intersection dot
      c.fillStyle = rgb(crestCols[k], 0.95);
      c.beginPath();
      c.arc(nowX, y, 3.6 + liveAmp * 1.8, 0, Math.PI * 2);
      c.fill();

      // Frosted translucent label pill pulsing softly with voice amplitude
      const tw = c.measureText(meta.short).width;
      const bx = nowX + 11;
      const bw = tw + 18;
      c.fillStyle = 'rgba(12,16,26,0.74)';
      c.beginPath();
      c.roundRect(bx, y - 11, bw, 22, 11);
      c.fill();
      c.strokeStyle = rgb(crestCols[k], 0.3 + liveAmp * 0.55);
      c.lineWidth = 1.1;
      c.stroke();

      c.fillStyle = '#f2ede4';
      c.fillText(meta.short, bx + 9, y + 0.5);
    }
  }

  // 7. Tactile Linen Paper Grain Overlay (eliminates 8-bit sky banding!)
  const tile = getGrainTile();
  if (tile) {
    const pat = c.createPattern(tile, 'repeat');
    if (pat) {
      c.fillStyle = pat;
      c.fillRect(0, 0, w, h);
    }
  }
}
