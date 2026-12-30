/**
 * Vesper v2 Glitch-Free Nocturnal Landscape Renderer (High-Res Mockup Fidelity).
 *
 * Eliminates every visual glitch while elevating fidelity to match our high-res mockups:
 *  - Persistent `LandscapeVisualState` smoothly morphs sky/hill palettes, moon phase,
 *    ridge elevations, badge Y positions, and loop brackets across frames (zero snap on Gravity/Loop!)
 *  - Per-timestamp biome lookup (`stopAtTime(evening, tt)`) so landmarks NEVER mutate on stop crossing
 *  - Gaussian-smoothed voice-leading ridges & 3-curve arcs (zero step-function cliffs!)
 *  - Warm twilight amber horizon scattering, subtle lunar craters & tilted 3D orbital pitch rings
 *  - Translucent overtone ribbon halos at the vertical playhead + circular frosted instrument medallions
 *    with custom vector icons on desktop and 5-dot energy meter pills on mobile!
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
    img.data[i + 3] = 6; // velvety ~2.4% monochrome linen grain
  }
  ctx.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

const rgb = (c: Rgb, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function hash(n: number, salt: number): number {
  const s = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const RIDGE_SAMPLES = 96;

export interface MedallionHit {
  voice: VoiceKey;
  x: number;
  y: number;
  w: number;
  h: number;
  isCircle: boolean;
}

export interface LandscapeVisualState {
  initialized: boolean;
  lastFrameSec: number;
  skyTop: Rgb;
  skyBot: Rgb;
  glow: Rgb;
  hills: [Rgb, Rgb, Rgb, Rgb];
  tension: number;
  density: number;
  moonLit: number;
  loopAlpha: number;
  holdAlpha: number;
  badgeY: [number, number, number, number];
  /** Smoothed normalized ridge heights [0..1] across screen X so Gravity morphs smoothly! */
  ridgeNorm: [Float32Array, Float32Array, Float32Array, Float32Array];
  /** Interactive hit targets for the 4 active voice medallions. */
  medallions: MedallionHit[];
}

export function createLandscapeState(): LandscapeVisualState {
  return {
    initialized: false,
    lastFrameSec: 0,
    skyTop: [12, 16, 28],
    skyBot: [36, 36, 48],
    glow: [236, 200, 138],
    hills: [
      [17, 21, 33],
      [26, 31, 45],
      [37, 42, 58],
      [49, 55, 73],
    ],
    tension: 0.22,
    density: 0.32,
    moonLit: 0.72,
    loopAlpha: 0,
    holdAlpha: 0,
    badgeY: [0, 0, 0, 0],
    ridgeNorm: [
      new Float32Array(RIDGE_SAMPLES),
      new Float32Array(RIDGE_SAMPLES),
      new Float32Array(RIDGE_SAMPLES),
      new Float32Array(RIDGE_SAMPLES),
    ],
    medallions: [],
  };
}

export function hitTestMedallion(state: LandscapeVisualState, x: number, y: number): VoiceKey | null {
  for (const m of state.medallions) {
    if (m.isCircle) {
      if (Math.hypot(x - m.x, y - m.y) <= m.w + 4) return m.voice;
    } else if (x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h) {
      return m.voice;
    }
  }
  return null;
}

export interface LandscapeRenderOpts {
  evening: ComposedEvening;
  curSec: number;
  liveClock: number;
  voiceLevels: Record<VoiceKey, number>;
  loopRange?: { startSec: number; endSec: number } | null;
  holdActive?: boolean;
  mutedVoices?: ReadonlySet<VoiceKey>;
  hoveredVoice?: VoiceKey | null;
  state: LandscapeVisualState;
  gravityBias?: number;
}

export function playheadXOf(width: number): number {
  return Math.round(width < 640 ? width * 0.20 : Math.min(width * 0.21, 240));
}

export function pxPerSecOf(width: number, totalSec: number): number {
  const visibleSec = width < 640 ? 38 : Math.max(54, Math.min(82, totalSec * 0.42));
  return width / visibleSec;
}

/** Smooth 5-tap Gaussian temporal kernel over chord voicings — broad rolling hills with zero harsh corners! */
const GAUSS_OFF = [-2.6, -1.3, 0, 1.3, 2.6];
const GAUSS_W = [0.10, 0.22, 0.36, 0.22, 0.10];

function sampleSmoothMidi(evening: ComposedEvening, k: number, t: number): number {
  let sum = 0;
  for (let i = 0; i < 5; i++) {
    const tt = clamp(t + GAUSS_OFF[i], 0, evening.totalSec);
    const ch = chordAtTime(evening, tt);
    sum += (ch ? ch.voicing[k] : 48 + k * 7) * GAUSS_W[i];
  }
  const swell = 0.95 * Math.sin(t * (0.16 + k * 0.045) + k * 2.15) + 0.45 * Math.cos(t * 0.09 + k * 1.4);
  return sum + swell;
}

export function sampleSmoothArc(
  evening: ComposedEvening,
  t: number,
  getter: (ch: NonNullable<ReturnType<typeof chordAtTime>>) => number,
): number {
  let sum = 0;
  for (let i = 0; i < 5; i++) {
    const tt = clamp(t + GAUSS_OFF[i] * 1.35, 0, evening.totalSec);
    const ch = chordAtTime(evening, tt);
    sum += (ch ? getter(ch) : 0.25) * GAUSS_W[i];
  }
  return clamp(sum, 0, 1);
}

/** Draw clean minimal vector instrument icon inside circular frosted desktop medallions. */
function drawVoiceIcon(c: CanvasRenderingContext2D, vk: VoiceKey, cx: number, cy: number, color: string): void {
  c.save();
  c.translate(cx, cy);
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 1.25;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  switch (vk) {
    case 'piano': {
      // Minimal upright keyboard icon
      c.strokeRect(-7, -5, 14, 10);
      c.beginPath();
      c.moveTo(-2.3, -5);
      c.lineTo(-2.3, 5);
      c.moveTo(2.3, -5);
      c.lineTo(2.3, 5);
      c.stroke();
      c.fillRect(-4.2, -5, 2.2, 5.5);
      c.fillRect(0.6, -5, 2.2, 5.5);
      break;
    }
    case 'strings': {
      // Violin/cello bow silhouette
      c.beginPath();
      c.moveTo(-7, 6);
      c.lineTo(7, -6);
      c.stroke();
      c.beginPath();
      c.moveTo(-6, 4.5);
      c.quadraticCurveTo(0, 1.5, 6, -4.5);
      c.stroke();
      break;
    }
    case 'harmonium': {
      // Bellows accordion folds
      c.strokeRect(-7, -5.5, 14, 11);
      for (const x of [-3.5, 0, 3.5]) {
        c.beginPath();
        c.moveTo(x, -5.5);
        c.lineTo(x, 5.5);
        c.stroke();
      }
      break;
    }
    case 'pipeOrgan': {
      // 4 church organ pipes
      const hs = [7, 11, 13, 9];
      [-5.2, -1.8, 1.8, 5.2].forEach((x, idx) => {
        c.beginPath();
        c.moveTo(x, 6);
        c.lineTo(x, 6 - hs[idx]);
        c.stroke();
      });
      c.beginPath();
      c.moveTo(-7, 6);
      c.lineTo(7, 6);
      c.stroke();
      break;
    }
    case 'clarinet': {
      // Woodwind bore + keys
      c.beginPath();
      c.moveTo(-6, 6);
      c.lineTo(6, -6);
      c.stroke();
      for (const d of [-2.5, 0, 2.5]) {
        c.beginPath();
        c.arc(d, -d, 1.1, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'steelpan': {
      // Orbital steelpan dome + mallet
      c.beginPath();
      c.ellipse(0, 1, 7.5, 4.2, 0, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(0, 1, 2.1, 0, Math.PI * 2);
      c.stroke();
      break;
    }
    case 'glass': {
      // Bowed glass halo ring
      c.beginPath();
      c.arc(0, -1, 5.2, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(0, 4.2);
      c.lineTo(0, 7.5);
      c.moveTo(-3.5, 7.5);
      c.lineTo(3.5, 7.5);
      c.stroke();
      break;
    }
    case 'wood': {
      // Marimba bars
      [-5, 0, 5].forEach((x, i) => {
        const h = 11 - i * 2;
        c.strokeRect(x - 1.6, -h * 0.5, 3.2, h);
      });
      break;
    }
    default: {
      // Warm sub sine wave
      c.beginPath();
      for (let x = -7; x <= 7; x += 1) {
        const y = Math.sin((x / 7) * Math.PI) * 4.2;
        if (x === -7) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      break;
    }
  }
  c.restore();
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
      c.fillRect(x - 11 * z, y - 17 * z, 22 * z, 22 * z);
      c.beginPath();
      c.moveTo(x - 13 * z, y - 17 * z);
      c.lineTo(x, y - 28 * z);
      c.lineTo(x + 13 * z, y - 17 * z);
      c.fill();
      c.fillRect(x - 8 * z, y - 38 * z, 7.5 * z, 22 * z);
      c.beginPath();
      c.moveTo(x - 9.2 * z, y - 38 * z);
      c.lineTo(x - 4.2 * z, y - 47 * z);
      c.lineTo(x + 0.8 * z, y - 38 * z);
      c.fill();
      // Tiny cross finial
      c.strokeStyle = rgb(hillCol);
      c.lineWidth = Math.max(1, 1.3 * z);
      c.beginPath();
      c.moveTo(x - 4.2 * z, y - 47 * z);
      c.lineTo(x - 4.2 * z, y - 53 * z);
      c.moveTo(x - 6.6 * z, y - 50.5 * z);
      c.lineTo(x - 1.8 * z, y - 50.5 * z);
      c.stroke();
      // Faint warm arched bell-tower window slit
      c.fillStyle = rgb(glowCol, 0.35);
      c.fillRect(x - 5.2 * z, y - 33 * z, 2 * z, 4.5 * z);
      break;
    }
    case 'cottage': {
      c.fillRect(x - 14 * z, y - 15 * z, 28 * z, 20 * z);
      c.beginPath();
      c.moveTo(x - 16.5 * z, y - 15 * z);
      c.lineTo(x, y - 27 * z);
      c.lineTo(x + 16.5 * z, y - 15 * z);
      c.fill();
      // Chimney
      c.fillRect(x + 6 * z, y - 25 * z, 3.6 * z, 8 * z);
      // Warm glowing amber lantern doorway halo (matching mockup!)
      const wx = x - 3 * z;
      const wy = y - 5 * z;
      const wg = c.createRadialGradient(wx, wy, 1.5, wx, wy, 26 * z);
      wg.addColorStop(0, rgb(glowCol, 0.82));
      wg.addColorStop(0.35, rgb(glowCol, 0.28));
      wg.addColorStop(1, rgb(glowCol, 0));
      c.fillStyle = wg;
      c.beginPath();
      c.arc(wx, wy, 26 * z, 0, Math.PI * 2);
      c.fill();
      // Arch doorway light
      c.fillStyle = '#fff2d0';
      c.beginPath();
      c.roundRect(wx - 2.6 * z, wy - 4.4 * z, 5.2 * z, 9 * z, [2.6 * z, 2.6 * z, 0, 0]);
      c.fill();
      break;
    }
    case 'cypress': {
      const h = (24 + seed * 18) * z;
      const w = h * 0.145;
      c.beginPath();
      c.moveTo(x - w * 0.5, y + 4 * z);
      c.bezierCurveTo(x - w * 1.45, y - h * 0.35, x - w * 0.72, y - h * 0.78, x, y - h);
      c.bezierCurveTo(x + w * 0.72, y - h * 0.78, x + w * 1.45, y - h * 0.35, x + w * 0.5, y + 4 * z);
      c.fill();
      break;
    }
    case 'pine': {
      const h = (20 + seed * 16) * z;
      c.beginPath();
      c.moveTo(x - 7 * z, y + 4 * z);
      c.lineTo(x, y - h);
      c.lineTo(x + 7 * z, y + 4 * z);
      c.fill();
      break;
    }
    case 'willow': {
      const h = (22 + seed * 7) * z;
      c.fillRect(x - 1.7 * z, y - h * 0.7, 3.4 * z, h * 0.85);
      c.beginPath();
      c.ellipse(x, y - h * 0.74, 12.5 * z, 7.5 * z, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgb(hillCol);
      c.lineWidth = Math.max(0.95, 1.25 * z);
      for (let i = -4; i <= 4; i++) {
        c.beginPath();
        c.moveTo(x + i * 2.6 * z, y - h * 0.68);
        c.quadraticCurveTo(x + i * 3.1 * z, y - h * 0.28, x + i * 2.8 * z, y + 0.5 * z);
        c.stroke();
      }
      break;
    }
    case 'oak': {
      const h = (17 + seed * 7) * z;
      c.fillRect(x - 1.8 * z, y - h * 0.65, 3.6 * z, h * 0.85);
      c.beginPath();
      c.arc(x - 5.5 * z, y - h * 0.72, 7 * z, 0, Math.PI * 2);
      c.arc(x + 5.5 * z, y - h * 0.7, 6.5 * z, 0, Math.PI * 2);
      c.arc(x, y - h * 0.94, 8 * z, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'ruin': {
      c.fillRect(x - 11 * z, y - 22 * z, 4.5 * z, 26 * z);
      c.fillRect(x + 6.5 * z, y - 20 * z, 4.5 * z, 24 * z);
      c.beginPath();
      c.arc(x, y - 15 * z, 8.8 * z, Math.PI, Math.PI * 2);
      c.lineWidth = 3.5 * z;
      c.strokeStyle = rgb(hillCol);
      c.stroke();
      break;
    }
    case 'stones': {
      c.fillRect(x - 10 * z, y - 13 * z, 3.6 * z, 16 * z);
      c.fillRect(x + 3 * z, y - 17 * z, 4 * z, 20 * z);
      break;
    }
    case 'pool': {
      // Shimmering moonlit valley pond (directly matching desktop mockup!)
      const py = y + 18 * z;
      const pw = (34 + seed * 22) * z;
      const ph = pw * 0.14;
      const nearMoon = Math.exp(-Math.pow((x - moonX) / 360, 2));
      const pg = c.createRadialGradient(x, py, 2, x, py, pw);
      pg.addColorStop(0, rgb(glowCol, 0.30 + 0.34 * nearMoon));
      pg.addColorStop(0.55, rgb(glowCol, 0.14));
      pg.addColorStop(1, rgb(glowCol, 0));
      c.fillStyle = pg;
      c.beginPath();
      c.ellipse(x, py, pw, ph, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgb(glowCol, 0.42 + 0.38 * nearMoon);
      c.fillRect(x - pw * 0.34, py - 1.0 * z, pw * 0.68, 1.4 * z);
      c.fillRect(x - pw * 0.22, py + 1.8 * z, pw * 0.44, 1.1 * z);
      c.fillRect(x - pw * 0.12, py + 4.0 * z, pw * 0.24, 0.9 * z);
      break;
    }
  }
}

export function renderLandscape(canvas: HTMLCanvasElement, opts: LandscapeRenderOpts): void {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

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

  const { evening, curSec, liveClock, voiceLevels, loopRange, holdActive, state } = opts;
  const isMobile = w < 640;

  const dt = state.initialized ? clamp(liveClock - state.lastFrameSec, 0.004, 0.1) : 1;
  state.lastFrameSec = liveClock;
  const alpha = state.initialized ? 1 - Math.exp(-dt * 4.2) : 1;
  const ridgeAlpha = state.initialized ? 1 - Math.exp(-dt * 6.5) : 1;

  const curChord = chordAtTime(evening, curSec);
  const curStop = stopAtTime(evening, curSec);
  const targetPal = curStop.palette;
  const targetTension = curChord ? sampleSmoothArc(evening, curSec, (ch) => ch.tension) : 0.2;
  const targetDensity = curChord ? sampleSmoothArc(evening, curSec, (ch) => ch.density) : 0.3;
  const away = curChord?.away ?? 0;
  const targetLit = clamp(1 - away * 0.13 - targetTension * 0.16, 0.24, 1.0);

  // Smoothly morph palette, atmospheric glow, moon phase & loop/hold alphas (ZERO snapping!)
  state.skyTop = lerpRgb(state.skyTop, targetPal.skyTop, alpha);
  state.skyBot = lerpRgb(state.skyBot, targetPal.skyBot, alpha);
  state.glow = lerpRgb(state.glow, targetPal.glow, alpha);
  for (let k = 0; k < 4; k++) {
    state.hills[k] = lerpRgb(state.hills[k], targetPal.hills[k], alpha);
  }
  state.tension = lerp(state.tension, targetTension, alpha);
  state.density = lerp(state.density, targetDensity, alpha);
  state.moonLit = lerp(state.moonLit, targetLit, alpha);
  state.loopAlpha = lerp(state.loopAlpha, loopRange ? 1 : 0, alpha * 1.4);
  state.holdAlpha = lerp(state.holdAlpha, holdActive ? 1 : 0, alpha * 1.4);

  const nowX = playheadXOf(w);
  const pxPerSec = pxPerSecOf(w, evening.totalSec);

  // Update smoothed ridge elevation grid (so Gravity morphing smoothly reshapes future mountains!)
  for (let k = 0; k < 4; k++) {
    const arr = state.ridgeNorm[k];
    for (let i = 0; i < RIDGE_SAMPLES; i++) {
      const x = (i / (RIDGE_SAMPLES - 1)) * w;
      const t = curSec + (x - nowX) / pxPerSec;
      const midi = sampleSmoothMidi(evening, k, t);
      const targetNorm = clamp((midi - 32) / 48, 0, 1);
      arr[i] = state.initialized ? lerp(arr[i], targetNorm, ridgeAlpha) : targetNorm;
    }
  }
  state.initialized = true;

  const ridgeYAtX = (k: number, x: number): number => {
    const fx = clamp((x / Math.max(1, w)) * (RIDGE_SAMPLES - 1), 0, RIDGE_SAMPLES - 1);
    const i0 = Math.floor(fx);
    const i1 = Math.min(RIDGE_SAMPLES - 1, i0 + 1);
    const norm = lerp(state.ridgeNorm[k][i0], state.ridgeNorm[k][i1], fx - i0);
    // Reserve lower ~16% for theory card breathing room on desktop
    const floorFrac = isMobile ? 0.90 : 0.87;
    const spanFrac = isMobile ? 0.48 : 0.49;
    return h * (floorFrac - norm * spanFrac);
  };

  // 1. Nocturnal Sky Gradient + Warm Twilight Dusk Horizon Scattering (matching mockup!)
  const sky = c.createLinearGradient(0, 0, 0, h * 0.82);
  sky.addColorStop(0, rgb(state.skyTop));
  sky.addColorStop(0.55, rgb(state.skyBot));
  sky.addColorStop(1, rgb(state.glow, 0.24 + 0.14 * state.tension));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // Soft warm amber horizon glow centered behind the upper hills
  const horX = isMobile ? w * 0.56 : w * 0.58;
  const horY = h * 0.46;
  const horR = Math.max(w, h) * 0.56;
  const horGlow = c.createRadialGradient(horX, horY, 10, horX, horY, horR);
  horGlow.addColorStop(0, rgb(state.glow, 0.24 + 0.12 * state.density));
  horGlow.addColorStop(0.45, rgb(state.glow, 0.08));
  horGlow.addColorStop(1, rgb(state.glow, 0));
  c.fillStyle = horGlow;
  c.fillRect(0, 0, w, h);

  // Subtle nocturnal starfield (stable coordinates, gentle twinkle)
  const starCount = isMobile ? 34 : Math.min(76, Math.round((w * h) / 6800));
  c.fillStyle = '#f6f2e9';
  for (let i = 0; i < starCount; i++) {
    const sx = hash(i, 1) * w;
    const sy = Math.pow(hash(i, 2), 1.4) * h * 0.44;
    const big = i % 9 === 0;
    const tw = big ? 0.55 + 0.45 * Math.sin(liveClock * (0.45 + hash(i, 4)) + i) : 0.32 + 0.52 * hash(i, 3);
    c.globalAlpha = tw * (1 - sy / (h * 0.48)) * 0.78;
    c.beginPath();
    c.arc(sx, sy, big ? 1.35 : 0.85, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  // 2. Volumetric Moon Corona + Crescent/Phase Disc + Subtle Craters + Tilted Pitch Constellation
  const moonX = isMobile ? nowX + Math.min(82, w * 0.22) : nowX + Math.min(185, w * 0.19);
  const moonY = h * (isMobile ? 0.27 : 0.25);
  const moonR = isMobile ? Math.max(18, Math.min(25, w * 0.062)) : Math.max(20, Math.min(31, h * 0.056));

  const corona = c.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 4.8);
  corona.addColorStop(0, rgb(state.glow, 0.30 + 0.14 * state.density));
  corona.addColorStop(0.38, rgb(state.glow, 0.10));
  corona.addColorStop(1, rgb(state.glow, 0));
  c.fillStyle = corona;
  c.beginPath();
  c.arc(moonX, moonY, moonR * 4.8, 0, Math.PI * 2);
  c.fill();

  c.save();
  c.translate(moonX, moonY);
  c.rotate(-0.28);
  // Subtle dark earthshine moon body
  c.fillStyle = 'rgba(245,240,228,0.10)';
  c.beginPath();
  c.arc(0, 0, moonR, 0, Math.PI * 2);
  c.fill();
  // Illuminated lunar phase clipped with delicate surface maria shading
  c.save();
  c.beginPath();
  c.arc(0, 0, moonR, -Math.PI / 2, Math.PI / 2);
  c.ellipse(0, 0, moonR * Math.abs(2 * state.moonLit - 1), moonR, 0, Math.PI / 2, -Math.PI / 2, state.moonLit < 0.5);
  c.closePath();
  const moonGrad = c.createRadialGradient(moonR * 0.25, -moonR * 0.2, 2, 0, 0, moonR * 1.15);
  moonGrad.addColorStop(0, '#fffaf0');
  moonGrad.addColorStop(0.65, rgb(state.glow, 0.96));
  moonGrad.addColorStop(1, rgb(state.glow, 0.78));
  c.fillStyle = moonGrad;
  c.fill();
  c.clip();
  // Whisper-soft lunar craters
  c.fillStyle = 'rgba(130,115,92,0.14)';
  c.beginPath();
  c.arc(moonR * 0.34, -moonR * 0.24, moonR * 0.22, 0, Math.PI * 2);
  c.arc(moonR * 0.22, moonR * 0.32, moonR * 0.16, 0, Math.PI * 2);
  c.arc(moonR * 0.55, moonR * 0.08, moonR * 0.12, 0, Math.PI * 2);
  c.fill();
  c.restore();
  c.restore();

  // Tilted 3D dashed pitch-class orbital rings & glowing planets
  if (curChord) {
    const orbitR = moonR * 2.05;
    c.save();
    c.strokeStyle = 'rgba(248,244,234,0.16)';
    c.lineWidth = 0.9;
    c.setLineDash([3, 4]);
    c.beginPath();
    c.arc(moonX, moonY, orbitR, 0, Math.PI * 2);
    c.stroke();

    c.translate(moonX, moonY);
    c.rotate(-0.22);
    c.strokeStyle = 'rgba(248,244,234,0.14)';
    c.setLineDash([]);
    c.beginPath();
    c.ellipse(0, 0, orbitR * 1.48, orbitR * 0.62, 0, 0, Math.PI * 2);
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
      if (isRoot) {
        const pg = c.createRadialGradient(ox, oy, 1, ox, oy, 10);
        pg.addColorStop(0, rgb(state.glow, 0.72));
        pg.addColorStop(1, rgb(state.glow, 0));
        c.fillStyle = pg;
        c.beginPath();
        c.arc(ox, oy, 10, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = isRoot ? '#fff8e8' : 'rgba(244,239,228,0.88)';
      c.beginPath();
      c.arc(ox, oy, isRoot ? 3.4 : 2.4, 0, Math.PI * 2);
      c.fill();

      const lx = moonX + Math.cos(ang) * (orbitR + 15);
      const ly = moonY + Math.sin(ang) * (orbitR + 15);
      c.fillStyle = isRoot ? '#f7ddb0' : 'rgba(235,230,220,0.86)';
      c.fillText(noteName(pc, curChord.tonic, curChord.modeKey), lx, ly);
    }
  }

  // Smoothly fading Loop-on-Tap Theory Companion bracket veil
  if (state.loopAlpha > 0.01 && loopRange) {
    const lx0 = nowX + (loopRange.startSec - curSec) * pxPerSec;
    const lx1 = nowX + (loopRange.endSec - curSec) * pxPerSec;
    const lw = Math.max(4, lx1 - lx0);
    const lg = c.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, rgb(state.glow, 0.03 * state.loopAlpha));
    lg.addColorStop(0.5, rgb(state.glow, 0.10 * state.loopAlpha));
    lg.addColorStop(1, rgb(state.glow, 0.03 * state.loopAlpha));
    c.fillStyle = lg;
    c.fillRect(lx0, 0, lw, h);
    c.strokeStyle = rgb(state.glow, 0.36 * state.loopAlpha);
    c.lineWidth = 1;
    c.setLineDash([4, 5]);
    c.beginPath();
    c.moveTo(lx0, h * 0.08);
    c.lineTo(lx0, h * 0.92);
    c.moveTo(lx1, h * 0.08);
    c.lineTo(lx1, h * 0.92);
    c.stroke();
    c.setLineDash([]);
  }

  // 3. Four Layered Silhouetted Voice-Leading Hills + Valley Mist + Per-Timestamp Biome Landmarks
  const crestCols: Rgb[] = [
    [136, 214, 198], // Sub / Bass (mint-teal)
    [206, 186, 236], // Harmonium / Tenor (soft lavender)
    [244, 218, 166], // Felt Piano / Alto (warm ivory-gold)
    [246, 243, 236], // Strings / Soprano (luminous pearl)
  ];
  const stepX = w > 900 ? 7 : 5;
  const zScale = clamp(h / 460, 0.72, 1.15);

  for (let k = 3; k >= 0; k--) {
    const pts: Array<[number, number]> = [];
    c.beginPath();
    c.moveTo(-stepX, h + 2);
    for (let x = -stepX; x <= w + stepX; x += stepX) {
      const y = ridgeYAtX(k, x);
      pts.push([x, y]);
      c.lineTo(x, y);
    }
    c.lineTo(w + stepX, h + 2);
    c.closePath();

    // Soft vertical atmospheric depth shading on each hill silhouette
    const hillGrad = c.createLinearGradient(0, h * 0.34, 0, h);
    hillGrad.addColorStop(0, rgb(state.hills[k], 0.96));
    hillGrad.addColorStop(1, rgb([state.hills[k][0] * 0.62, state.hills[k][1] * 0.64, state.hills[k][2] * 0.72], 1));
    c.fillStyle = hillGrad;
    c.fill();

    // Painterly valley mist strata separating each ridge
    const mistY = h * (0.48 + (3 - k) * 0.095);
    const mist = c.createLinearGradient(0, mistY - 36, 0, mistY + 42);
    mist.addColorStop(0, rgb(state.glow, 0));
    mist.addColorStop(0.5, rgb(state.glow, 0.068 + 0.035 * state.density));
    mist.addColorStop(1, rgb(state.glow, 0));
    c.fillStyle = mist;
    c.fillRect(0, mistY - 36, w, 78);

    // Biome landmarks: look up stop AT THE LANDMARK'S OWN TIME `tt` so silhouettes NEVER mutate!
    if (k <= 2) {
      const landEvery = k === 2 ? 22 : k === 1 ? 18 : 26;
      const firstI = Math.floor((curSec - (nowX + 60) / pxPerSec) / landEvery);
      const lastI = Math.ceil((curSec + (w - nowX + 60) / pxPerSec) / landEvery);
      for (let idx = firstI; idx <= lastI; idx++) {
        const tt = idx * landEvery + hash(idx, 10 + k) * landEvery * 0.42;
        if (tt < 0 || tt > evening.totalSec) continue;
        const x = nowX + (tt - curSec) * pxPerSec;
        if (x < -48 || x > w + 48) continue;
        const y = ridgeYAtX(k, x);
        const landStop = stopAtTime(evening, tt);
        const flora = landStop.flora;
        const pick = flora[Math.abs(idx * 7 + k * 3) % flora.length];
        if (pick === 'pool' && (k > 1 || Math.abs(x - nowX) < 115)) continue;
        // Keep chapel/cottage clear of the immediate playhead badges on the left
        if ((pick === 'chapel' || pick === 'cottage') && Math.abs(x - nowX) < 72) continue;
        drawLandmark(
          c,
          pick,
          x,
          y,
          zScale * (k === 2 ? 0.74 : k === 1 ? 0.96 : 1.06),
          state.hills[k],
          state.glow,
          hash(idx, 30 + k),
          moonX,
        );
      }
    }

    // Luminous Voice-Leading Ridge Crest + Delicate Overtone Wave Halo at Playhead (matching mockup!)
    const lg = c.createLinearGradient(0, 0, w, 0);
    const pNow = clamp(nowX / w, 0.04, 0.96);
    lg.addColorStop(0, rgb(crestCols[k], 0.24));
    lg.addColorStop(pNow, rgb(crestCols[k], 0.96));
    lg.addColorStop(Math.min(0.99, pNow + 0.34), rgb(crestCols[k], 0.38));
    lg.addColorStop(1, rgb(crestCols[k], 0.14));
    c.strokeStyle = lg;
    c.lineWidth = k === 3 ? 2.0 : 1.5;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();

    // Translucent resonant overtone wave arching over the playhead intersection
    const haloSpan = isMobile ? 54 : 96;
    c.save();
    c.beginPath();
    for (let dx = -haloSpan; dx <= haloSpan; dx += 4) {
      const px = nowX + dx;
      if (px < 0 || px > w) continue;
      const bell = Math.exp(-Math.pow(dx / (haloSpan * 0.42), 2));
      const py = ridgeYAtX(k, px) - bell * (isMobile ? 9 : 14);
      if (dx === -haloSpan) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.strokeStyle = rgb(crestCols[k], 0.42);
    c.lineWidth = 1.25;
    c.stroke();
    c.restore();
  }

  // 4. Luminous Suspension Tension Arcs & Golden Cadence Moonbeam Starbursts!
  for (const ch of evening.chords) {
    const x0 = nowX + (ch.at - curSec) * pxPerSec;
    const x1 = nowX + (ch.at + ch.dur - curSec) * pxPerSec;
    if (x1 < -30 || x0 > w + 30) continue;
    const topY = ridgeYAtX(3, clamp(x0, 0, w));

    if (ch.suspension) {
      const xm = lerp(x0, x1, ch.suspension.resolveAt);
      const yEnd = ridgeYAtX(3, clamp(xm, 0, w));
      c.strokeStyle = 'rgba(127,200,214,0.88)';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(x0, topY);
      c.quadraticCurveTo((x0 + xm) * 0.5, Math.min(topY, yEnd) - 16, xm, yEnd);
      c.stroke();
      c.fillStyle = '#7fc8d6';
      c.beginPath();
      c.arc(xm, yEnd, 2.8, 0, Math.PI * 2);
      c.fill();
    }

    if (ch.isArrival || ch.isPivot) {
      const col: Rgb = ch.isPivot ? [196, 156, 224] : [248, 218, 138];
      const beam = c.createLinearGradient(0, topY - 90, 0, topY + 26);
      beam.addColorStop(0, rgb(col, 0));
      beam.addColorStop(0.68, rgb(col, 0.24));
      beam.addColorStop(1, rgb(col, 0));
      c.fillStyle = beam;
      c.fillRect(x0 - 11, topY - 90, 22, 116);

      // Golden starburst glow right on the arrival ridge (matching mobile & desktop mockups!)
      const bloom = c.createRadialGradient(x0, topY, 1, x0, topY, 18);
      bloom.addColorStop(0, '#fffaf0');
      bloom.addColorStop(0.32, rgb(col, 0.92));
      bloom.addColorStop(1, rgb(col, 0));
      c.fillStyle = bloom;
      c.beginPath();
      c.arc(x0, topY, 18, 0, Math.PI * 2);
      c.fill();
    }
  }

  // 5. Smooth 3-Curve Emotional Arc (Density / Tension / Intimacy) along bottom horizon (desktop only; mobile renders inside Theory card!)
  if (!isMobile) {
    const bandTop = h - 40;
    const bandH = 26;
    const drawCurve = (getter: (ch: NonNullable<typeof curChord>) => number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = 1.35;
      c.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const t = clamp(curSec + (x - nowX) / pxPerSec, 0, evening.totalSec);
        const val = sampleSmoothArc(evening, t, getter);
        const y = bandTop + bandH * (1 - val);
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    };
    drawCurve((ch) => ch.density, 'rgba(232,198,128,0.48)');
    drawCurve((ch) => ch.tension, 'rgba(127,200,214,0.58)');
    drawCurve((ch) => ch.intimacy, 'rgba(196,155,212,0.42)');
  }

  // 6. Crisp Vertical Ivory Playhead + Breathing Hold-Chord Aura + Instrument Medallions
  if (state.holdAlpha > 0.01) {
    const pulse = 0.72 + 0.28 * Math.sin(liveClock * 1.15);
    const hw = 48 * pulse;
    const hg = c.createLinearGradient(nowX - hw, 0, nowX + hw, 0);
    hg.addColorStop(0, rgb(state.glow, 0));
    hg.addColorStop(0.5, rgb(state.glow, 0.20 * state.holdAlpha * pulse));
    hg.addColorStop(1, rgb(state.glow, 0));
    c.fillStyle = hg;
    c.fillRect(nowX - hw, h * 0.05, hw * 2, h * 0.9);
  }

  const pg = c.createLinearGradient(0, h * 0.04, 0, h * 0.96);
  pg.addColorStop(0, 'rgba(255,250,240,0)');
  pg.addColorStop(0.14, state.holdAlpha > 0.3 ? 'rgba(246,216,144,0.96)' : 'rgba(255,250,240,0.88)');
  pg.addColorStop(0.88, state.holdAlpha > 0.3 ? 'rgba(246,216,144,0.88)' : 'rgba(255,250,240,0.82)');
  pg.addColorStop(1, 'rgba(255,250,240,0)');
  c.strokeStyle = pg;
  c.lineWidth = 1.4 + state.holdAlpha * 0.7;
  c.beginPath();
  c.moveTo(nowX, h * 0.04);
  c.lineTo(nowX, h * 0.96);
  c.stroke();

  const mutedVoices = opts.mutedVoices;
  const hoveredVoice = opts.hoveredVoice ?? null;
  const activeVoices = [...VOICE_KEYS]
    .filter((k) => curStop.mix[k] > 0.08 || mutedVoices?.has(k))
    .sort((a, b) => (mutedVoices?.has(b) ? 0.95 : curStop.mix[b]) - (mutedVoices?.has(a) ? 0.95 : curStop.mix[a]))
    .slice(0, 4);
  while (activeVoices.length < 4) activeVoices.push('sub');
  const ridgeVoices = [...activeVoices].reverse(); // bottom (0) -> top (3)

  const topBound = h * 0.24;
  const botBound = h * (isMobile ? 0.84 : 0.71);
  const minGap = isMobile ? 42 : 66;
  const targetYs = [0, 1, 2, 3].map((k) => clamp(ridgeYAtX(k, nowX), topBound, botBound));
  for (let pass = 0; pass < 14; pass++) {
    for (let i = 0; i < 3; i++) {
      const gap = minGap - (targetYs[i] - targetYs[i + 1]);
      if (gap > 0) {
        targetYs[i] += gap * 0.5;
        targetYs[i + 1] -= gap * 0.5;
      }
    }
    if (targetYs[0] > botBound) {
      const shift = targetYs[0] - botBound;
      for (let i = 0; i < 4; i++) targetYs[i] -= shift;
    }
    if (targetYs[3] < topBound) {
      const shift = topBound - targetYs[3];
      for (let i = 0; i < 4; i++) targetYs[i] += shift;
    }
  }
  for (let k = 0; k < 4; k++) {
    const clampedY = clamp(targetYs[k], topBound, botBound);
    state.badgeY[k] = state.badgeY[k] === 0 ? clampedY : lerp(state.badgeY[k], clampedY, alpha * 1.4);
  }

  state.medallions = [];

  for (let k = 0; k < 4; k++) {
    const y = state.badgeY[k];
    const vk = ridgeVoices[k];
    const isMuted = !!mutedVoices?.has(vk);
    const isHovered = hoveredVoice === vk;
    const liveAmp = isMuted ? 0 : voiceLevels[vk] ?? 0;
    const meta = VOICE_META[vk];

    // Glowing white-core playhead bead
    const beadGlow = c.createRadialGradient(nowX, y, 1, nowX, y, 11 + liveAmp * 5);
    beadGlow.addColorStop(0, isMuted ? 'rgba(200,206,216,0.45)' : '#fffdf8');
    beadGlow.addColorStop(0.35, rgb(crestCols[k], isMuted ? 0.22 : 0.82));
    beadGlow.addColorStop(1, rgb(crestCols[k], 0));
    c.fillStyle = beadGlow;
    c.beginPath();
    c.arc(nowX, y, 11 + liveAmp * 5, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = isMuted ? 'rgba(180,188,204,0.45)' : '#fffdf8';
    c.beginPath();
    c.arc(nowX, y, 3.3 + liveAmp * 1.1, 0, Math.PI * 2);
    c.fill();

    if (!isMobile) {
      const mx = nowX + 34;
      const mr = 17.5;
      state.medallions.push({ voice: vk, x: mx, y, w: mr, h: mr, isCircle: true });

      c.fillStyle = isHovered ? 'rgba(24,32,50,0.88)' : 'rgba(13,18,30,0.72)';
      c.beginPath();
      c.arc(mx, y, mr, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = isMuted
        ? 'rgba(160,170,188,0.28)'
        : rgb(crestCols[k], isHovered ? 0.92 : 0.34 + liveAmp * 0.56);
      c.lineWidth = isHovered ? 1.7 : 1.25;
      c.stroke();

      drawVoiceIcon(c, vk, mx, y, isMuted ? 'rgba(160,170,188,0.38)' : rgb(crestCols[k], 0.95));

      if (isMuted) {
        c.strokeStyle = 'rgba(217,146,112,0.82)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(mx - 10, y - 10);
        c.lineTo(mx + 10, y + 10);
        c.stroke();
      }

      c.font = '500 12px "Outfit Variable", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.fillStyle = isMuted ? 'rgba(160,170,188,0.52)' : 'rgba(242,237,228,0.92)';
      c.fillText(meta.short, mx, y + mr + 4);
    } else {
      c.font = '500 12px "Outfit Variable", system-ui, sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      const tw = c.measureText(meta.short).width;
      const bx = nowX + 12;
      const bw = Math.max(78, tw + 20);
      const bh = 32;
      state.medallions.push({ voice: vk, x: bx, y: y - bh * 0.5, w: bw, h: bh, isCircle: false });

      c.fillStyle = isMuted ? 'rgba(14,19,31,0.55)' : 'rgba(14,19,31,0.78)';
      c.beginPath();
      c.roundRect(bx, y - bh * 0.5, bw, bh, 9);
      c.fill();
      c.strokeStyle = isMuted ? 'rgba(217,146,112,0.38)' : rgb(crestCols[k], 0.28 + liveAmp * 0.48);
      c.lineWidth = 1;
      c.stroke();

      c.fillStyle = isMuted ? 'rgba(170,178,194,0.55)' : '#f2ede4';
      c.fillText(meta.short, bx + 10, y - 5);

      const litDots = isMuted ? 0 : Math.max(1, Math.round((curStop.mix[vk] * 0.65 + liveAmp * 0.45) * 5));
      for (let dIdx = 0; dIdx < 5; dIdx++) {
        c.fillStyle = dIdx < litDots ? rgb(crestCols[k], 0.92) : 'rgba(242,237,228,0.18)';
        c.beginPath();
        c.arc(bx + 12 + dIdx * 8, y + 8, 2.0, 0, Math.PI * 2);
        c.fill();
      }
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
