/**
 * Vesper v5 Calm Concept-Art Nocturnal Landscape Renderer.
 *
 * Faithful to our high-res nocturnal countryside concept art while staying understated & serene:
 *  - Four monumental, rock-steady parallax Tuscan hills that drift imperceptibly and NEVER jump
 *    or bounce on chord changes (decoupled from raw MIDI jumps; only subtle +-2.5% macro breath!)
 *  - Painterly valley mist strata, warm amber twilight horizon glow, moonlit valley pond,
 *    hilltop chapel with cross finial, lantern-lit cottage, cypresses, and weeping willows
 *  - Four separate, muted low-saturation voice-leading ribbons on the left ~42% of the canvas
 *    with translucent playhead overtone crests that fade gracefully into twilight mist
 *  - Interactive circular frosted instrument medallions (click to mute/restore, Shift+Click solo)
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
    img.data[i + 3] = 5; // subtle ~2% linen grain eliminating sky banding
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

const RIBBON_SAMPLES = 72;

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
  /** Smoothed gentle vertical offsets [-1..1] for the 4 muted left-side voice-leading ribbons. */
  ribbonOffset: [Float32Array, Float32Array, Float32Array, Float32Array];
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
    ribbonOffset: [
      new Float32Array(RIBBON_SAMPLES),
      new Float32Array(RIBBON_SAMPLES),
      new Float32Array(RIBBON_SAMPLES),
      new Float32Array(RIBBON_SAMPLES),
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
  return Math.round(width < 640 ? width * 0.20 : Math.min(width * 0.19, 225));
}

export function pxPerSecOf(width: number, totalSec: number): number {
  const visibleSec = width < 640 ? 40 : Math.max(58, Math.min(86, totalSec * 0.35));
  return width / visibleSec;
}

/** Wide Gaussian kernel for serene, understated voice-leading ribbon contours. */
const GAUSS_OFF = [-3.6, -1.8, 0, 1.8, 3.6];
const GAUSS_W = [0.11, 0.22, 0.34, 0.22, 0.11];
const VOICE_REST_MIDI = [42, 54, 62, 70];

function sampleRibbonOffset(evening: ComposedEvening, k: number, t: number): number {
  let sum = 0;
  for (let i = 0; i < 5; i++) {
    const tt = clamp(t + GAUSS_OFF[i], 0, evening.totalSec);
    const ch = chordAtTime(evening, tt);
    sum += (ch ? ch.voicing[k] : VOICE_REST_MIDI[k]) * GAUSS_W[i];
  }
  // Normalize gently around each voice's natural resting register so ribbons stay calm & never cross wildly
  return clamp((sum - VOICE_REST_MIDI[k]) / 10, -1, 1);
}

export function sampleSmoothArc(
  evening: ComposedEvening,
  t: number,
  getter: (ch: NonNullable<ReturnType<typeof chordAtTime>>) => number,
): number {
  let sum = 0;
  for (let i = 0; i < 5; i++) {
    const tt = clamp(t + GAUSS_OFF[i] * 1.4, 0, evening.totalSec);
    const ch = chordAtTime(evening, tt);
    sum += (ch ? getter(ch) : 0.25) * GAUSS_W[i];
  }
  return clamp(sum, 0, 1);
}

/**
 * Serene, monumental Tuscan countryside hill profile (layer 3 = far horizon -> layer 0 = dark foreground).
 * Completely decoupled from raw chord MIDI jumps — moves only via glacial parallax scroll + whisper-soft
 * macro tension breathing (+-2.2%), matching our concept art painting!
 */
function sereneHillY(layer: number, u: number, h: number, curSec: number, macroTension: number): number {
  const breath = (macroTension - 0.35) * 0.022 * h;
  if (layer === 3) {
    // Distant misty horizon range (gently undulating behind warm twilight amber glow)
    const p = u + curSec * 0.00055;
    const wave =
      Math.sin(p * Math.PI * 2.1 + 0.6) * 0.032 +
      Math.sin(p * Math.PI * 4.4 + 2.1) * 0.015 +
      Math.cos(p * Math.PI * 1.2 + 0.4) * 0.018;
    return h * (0.485 - wave) - breath * 0.7;
  }
  if (layer === 2) {
    // Chapel ridge: iconic sweeping hill rising serenely on the right-center (u ~ 0.68)
    const p = u + curSec * 0.00105;
    const chapelMound = Math.exp(-Math.pow((u - 0.69) / 0.24, 2)) * 0.105;
    const farSlope = Math.sin(p * Math.PI * 2.2 - 0.4) * 0.028 + Math.cos(p * Math.PI * 3.8 + 1.1) * 0.012;
    return h * (0.555 - chapelMound - farSlope) - breath * 0.55;
  }
  if (layer === 1) {
    // Mid-foreground cottage & willow ridge: broad graceful roll across right side
    const p = u + curSec * 0.00165;
    const cottageRoll = Math.exp(-Math.pow((u - 0.80) / 0.26, 2)) * 0.068;
    const leftSlope = Math.exp(-Math.pow((u - 0.22) / 0.24, 2)) * 0.042;
    const undul = Math.sin(p * Math.PI * 2.4 + 1.4) * 0.022;
    return h * (0.655 - cottageRoll - leftSlope - undul) - breath * 0.35;
  }
  // Layer 0: Dark velvety foreground ridge sloping calmly down toward the moonlit pond hollow (u ~ 0.64)
  const p = u + curSec * 0.0023;
  const leftHill = Math.exp(-Math.pow((u - 0.16) / 0.26, 2)) * 0.095;
  const rightKnoll = Math.exp(-Math.pow((u - 0.90) / 0.22, 2)) * 0.088;
  const gentle = Math.sin(p * Math.PI * 1.9 + 0.5) * 0.016;
  return h * (0.785 - leftHill - rightKnoll - gentle);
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
      c.beginPath();
      c.ellipse(0, 1, 7.5, 4.2, 0, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(0, 1, 2.1, 0, Math.PI * 2);
      c.stroke();
      break;
    }
    case 'glass': {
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
      [-5, 0, 5].forEach((x, i) => {
        const h = 11 - i * 2;
        c.strokeRect(x - 1.6, -h * 0.5, 3.2, h);
      });
      break;
    }
    default: {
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
      c.fillRect(x - 12 * z, y - 18 * z, 24 * z, 23 * z);
      c.beginPath();
      c.moveTo(x - 14 * z, y - 18 * z);
      c.lineTo(x, y - 29 * z);
      c.lineTo(x + 14 * z, y - 18 * z);
      c.fill();
      c.fillRect(x - 8.5 * z, y - 40 * z, 8 * z, 23 * z);
      c.beginPath();
      c.moveTo(x - 9.8 * z, y - 40 * z);
      c.lineTo(x - 4.5 * z, y - 50 * z);
      c.lineTo(x + 0.8 * z, y - 40 * z);
      c.fill();
      c.strokeStyle = rgb(hillCol);
      c.lineWidth = Math.max(1, 1.35 * z);
      c.beginPath();
      c.moveTo(x - 4.5 * z, y - 50 * z);
      c.lineTo(x - 4.5 * z, y - 57 * z);
      c.moveTo(x - 7.0 * z, y - 54 * z);
      c.lineTo(x - 2.0 * z, y - 54 * z);
      c.stroke();
      c.fillStyle = rgb(glowCol, 0.36);
      c.fillRect(x - 5.5 * z, y - 34 * z, 2.1 * z, 4.8 * z);
      break;
    }
    case 'cottage': {
      c.fillRect(x - 16 * z, y - 17 * z, 32 * z, 22 * z);
      c.beginPath();
      c.moveTo(x - 19 * z, y - 17 * z);
      c.lineTo(x, y - 30 * z);
      c.lineTo(x + 19 * z, y - 17 * z);
      c.fill();
      c.fillRect(x + 7 * z, y - 28 * z, 4 * z, 9 * z);
      const wx = x - 3 * z;
      const wy = y - 5 * z;
      const wg = c.createRadialGradient(wx, wy, 1.5, wx, wy, 32 * z);
      wg.addColorStop(0, rgb(glowCol, 0.84));
      wg.addColorStop(0.32, rgb(glowCol, 0.28));
      wg.addColorStop(1, rgb(glowCol, 0));
      c.fillStyle = wg;
      c.beginPath();
      c.arc(wx, wy, 32 * z, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff3d4';
      c.beginPath();
      c.roundRect(wx - 2.8 * z, wy - 4.8 * z, 5.6 * z, 9.8 * z, [2.8 * z, 2.8 * z, 0, 0]);
      c.fill();
      break;
    }
    case 'cypress': {
      const h = (26 + seed * 20) * z;
      const w = h * 0.145;
      c.beginPath();
      c.moveTo(x - w * 0.5, y + 4 * z);
      c.bezierCurveTo(x - w * 1.45, y - h * 0.35, x - w * 0.72, y - h * 0.78, x, y - h);
      c.bezierCurveTo(x + w * 0.72, y - h * 0.78, x + w * 1.45, y - h * 0.35, x + w * 0.5, y + 4 * z);
      c.fill();
      break;
    }
    case 'pine': {
      const h = (22 + seed * 16) * z;
      c.beginPath();
      c.moveTo(x - 7.5 * z, y + 4 * z);
      c.lineTo(x, y - h);
      c.lineTo(x + 7.5 * z, y + 4 * z);
      c.fill();
      break;
    }
    case 'willow': {
      const h = (26 + seed * 8) * z;
      c.fillRect(x - 1.9 * z, y - h * 0.7, 3.8 * z, h * 0.85);
      c.beginPath();
      c.ellipse(x, y - h * 0.74, 14.5 * z, 8.2 * z, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgb(hillCol);
      c.lineWidth = Math.max(1, 1.3 * z);
      for (let i = -4; i <= 4; i++) {
        c.beginPath();
        c.moveTo(x + i * 2.9 * z, y - h * 0.68);
        c.quadraticCurveTo(x + i * 3.4 * z, y - h * 0.28, x + i * 3.1 * z, y + 0.5 * z);
        c.stroke();
      }
      break;
    }
    case 'oak': {
      const h = (19 + seed * 7) * z;
      c.fillRect(x - 2 * z, y - h * 0.65, 4 * z, h * 0.85);
      c.beginPath();
      c.arc(x - 6 * z, y - h * 0.72, 7.6 * z, 0, Math.PI * 2);
      c.arc(x + 6 * z, y - h * 0.7, 7 * z, 0, Math.PI * 2);
      c.arc(x, y - h * 0.94, 8.6 * z, 0, Math.PI * 2);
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
      const pw = (48 + seed * 24) * z;
      const ph = pw * 0.14;
      const nearMoon = Math.exp(-Math.pow((x - moonX) / 420, 2));
      const pg = c.createRadialGradient(x, y, 2, x, y, pw);
      pg.addColorStop(0, rgb(glowCol, 0.24 + 0.26 * nearMoon));
      pg.addColorStop(0.55, rgb(glowCol, 0.11));
      pg.addColorStop(1, rgb(glowCol, 0));
      c.fillStyle = pg;
      c.beginPath();
      c.ellipse(x, y, pw, ph, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgb(glowCol, 0.34 + 0.32 * nearMoon);
      c.fillRect(x - pw * 0.30, y - 1.1 * z, pw * 0.60, 1.3 * z);
      c.fillRect(x - pw * 0.20, y + 1.8 * z, pw * 0.40, 1.1 * z);
      c.fillRect(x - pw * 0.11, y + 4.2 * z, pw * 0.22, 0.9 * z);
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
  const alpha = state.initialized ? 1 - Math.exp(-dt * 2.4) : 1;
  const ribbonAlpha = state.initialized ? 1 - Math.exp(-dt * 4.5) : 1;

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

  // 1. Nocturnal Sky Gradient + Warm Amber Twilight Dusk Horizon Scattering (matching concept art!)
  const sky = c.createLinearGradient(0, 0, 0, h * 0.78);
  sky.addColorStop(0, rgb(state.skyTop));
  sky.addColorStop(0.56, rgb(state.skyBot));
  sky.addColorStop(1, rgb(state.glow, 0.22 + 0.10 * state.tension));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // Soft warm twilight glow behind the chapel ridge
  const horX = isMobile ? w * 0.56 : w * 0.56;
  const horY = h * 0.44;
  const horR = Math.max(w, h) * 0.54;
  const horGlow = c.createRadialGradient(horX, horY, 12, horX, horY, horR);
  horGlow.addColorStop(0, rgb(state.glow, 0.26 + 0.08 * state.density));
  horGlow.addColorStop(0.42, rgb(state.glow, 0.09));
  horGlow.addColorStop(1, rgb(state.glow, 0));
  c.fillStyle = horGlow;
  c.fillRect(0, 0, w, h);

  // Subtle nocturnal starfield
  const starCount = isMobile ? 32 : Math.min(72, Math.round((w * h) / 7200));
  c.fillStyle = '#f6f2e9';
  for (let i = 0; i < starCount; i++) {
    const sx = hash(i, 1) * w;
    const sy = Math.pow(hash(i, 2), 1.45) * h * 0.42;
    const big = i % 9 === 0;
    const tw = big ? 0.55 + 0.45 * Math.sin(liveClock * (0.42 + hash(i, 4)) + i) : 0.30 + 0.50 * hash(i, 3);
    c.globalAlpha = tw * (1 - sy / (h * 0.46)) * 0.72;
    c.beginPath();
    c.arc(sx, sy, big ? 1.3 : 0.85, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  // 2. Volumetric Moon Corona + Crescent/Phase Disc + Subtle Craters + Tilted Pitch Constellation
  const moonX = isMobile ? nowX + Math.min(82, w * 0.22) : nowX + Math.min(185, w * 0.18);
  const moonY = h * (isMobile ? 0.295 : 0.285);
  const moonR = isMobile ? Math.max(17, Math.min(24, w * 0.058)) : Math.max(20, Math.min(28, h * 0.052));

  const corona = c.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 4.6);
  corona.addColorStop(0, rgb(state.glow, 0.28 + 0.10 * state.density));
  corona.addColorStop(0.38, rgb(state.glow, 0.09));
  corona.addColorStop(1, rgb(state.glow, 0));
  c.fillStyle = corona;
  c.beginPath();
  c.arc(moonX, moonY, moonR * 4.6, 0, Math.PI * 2);
  c.fill();

  c.save();
  c.translate(moonX, moonY);
  c.rotate(-0.28);
  c.fillStyle = 'rgba(245,240,228,0.09)';
  c.beginPath();
  c.arc(0, 0, moonR, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.beginPath();
  c.arc(0, 0, moonR, -Math.PI / 2, Math.PI / 2);
  c.ellipse(0, 0, moonR * Math.abs(2 * state.moonLit - 1), moonR, 0, Math.PI / 2, -Math.PI / 2, state.moonLit < 0.5);
  c.closePath();
  const moonGrad = c.createRadialGradient(moonR * 0.25, -moonR * 0.2, 2, 0, 0, moonR * 1.15);
  moonGrad.addColorStop(0, '#fffaf0');
  moonGrad.addColorStop(0.65, rgb(state.glow, 0.94));
  moonGrad.addColorStop(1, rgb(state.glow, 0.74));
  c.fillStyle = moonGrad;
  c.fill();
  c.clip();
  c.fillStyle = 'rgba(130,115,92,0.13)';
  c.beginPath();
  c.arc(moonR * 0.34, -moonR * 0.24, moonR * 0.22, 0, Math.PI * 2);
  c.arc(moonR * 0.22, moonR * 0.32, moonR * 0.16, 0, Math.PI * 2);
  c.arc(moonR * 0.55, moonR * 0.08, moonR * 0.12, 0, Math.PI * 2);
  c.fill();
  c.restore();
  c.restore();

  if (curChord) {
    const orbitR = moonR * 2.02;
    c.save();
    c.strokeStyle = 'rgba(248,244,234,0.14)';
    c.lineWidth = 0.85;
    c.setLineDash([3, 4]);
    c.beginPath();
    c.arc(moonX, moonY, orbitR, 0, Math.PI * 2);
    c.stroke();

    c.translate(moonX, moonY);
    c.rotate(-0.22);
    c.strokeStyle = 'rgba(248,244,234,0.12)';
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
        const pg = c.createRadialGradient(ox, oy, 1, ox, oy, 9);
        pg.addColorStop(0, rgb(state.glow, 0.65));
        pg.addColorStop(1, rgb(state.glow, 0));
        c.fillStyle = pg;
        c.beginPath();
        c.arc(ox, oy, 9, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = isRoot ? '#fff8e8' : 'rgba(244,239,228,0.82)';
      c.beginPath();
      c.arc(ox, oy, isRoot ? 3.2 : 2.2, 0, Math.PI * 2);
      c.fill();

      const lx = moonX + Math.cos(ang) * (orbitR + 14);
      const ly = moonY + Math.sin(ang) * (orbitR + 14);
      c.fillStyle = isRoot ? '#f2dbb4' : 'rgba(230,225,215,0.80)';
      c.fillText(noteName(pc, curChord.tonic, curChord.modeKey), lx, ly);
    }
  }

  // Smoothly fading Loop-on-Tap Theory Companion bracket veil
  if (state.loopAlpha > 0.01 && loopRange) {
    const lx0 = nowX + (loopRange.startSec - curSec) * pxPerSec;
    const lx1 = nowX + (loopRange.endSec - curSec) * pxPerSec;
    const lw = Math.max(4, lx1 - lx0);
    const lg = c.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, rgb(state.glow, 0.02 * state.loopAlpha));
    lg.addColorStop(0.5, rgb(state.glow, 0.08 * state.loopAlpha));
    lg.addColorStop(1, rgb(state.glow, 0.02 * state.loopAlpha));
    c.fillStyle = lg;
    c.fillRect(lx0, 0, lw, h);
    c.strokeStyle = rgb(state.glow, 0.28 * state.loopAlpha);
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

  // 3. Four Serene, Monumental Parallax Countryside Hills + Valley Mist + Rock-Steady Landmarks!
  const stepX = w > 900 ? 8 : 6;
  const zScale = clamp(h / 460, 0.72, 1.15);
  const flora = curStop.flora;
  const hasChapel = flora.includes('chapel');
  const hasCottage = flora.includes('cottage');
  const hasRuin = flora.includes('ruin');
  const hasWillow = flora.includes('willow');
  const treeKind: WorldProfile['flora'][number] = flora.includes('cypress') ? 'cypress' : flora.includes('pine') ? 'pine' : 'oak';

  // Parallax horizontal wrap helper so silhouettes glide imperceptibly & stay completely serene
  const wrapU = (baseU: number, speed: number): number => {
    const raw = (baseU - curSec * speed) % 1.24;
    return (raw < 0 ? raw + 1.24 : raw) - 0.12;
  };

  for (let layer = 3; layer >= 0; layer--) {
    c.beginPath();
    c.moveTo(-stepX, h + 2);
    for (let x = -stepX; x <= w + stepX; x += stepX) {
      const u = x / Math.max(1, w);
      const y = sereneHillY(layer, u, h, curSec, state.tension);
      c.lineTo(x, y);
    }
    c.lineTo(w + stepX, h + 2);
    c.closePath();

    // Soft atmospheric depth gradient on each countryside hill
    const col = state.hills[layer];
    const hillGrad = c.createLinearGradient(0, h * 0.36, 0, h);
    hillGrad.addColorStop(0, rgb(col, 0.97));
    hillGrad.addColorStop(1, rgb([col[0] * 0.56, col[1] * 0.58, col[2] * 0.66], 1));
    c.fillStyle = hillGrad;
    c.fill();

    // Delicate rim-light mist along the hill shoulder (warm twilight scatter, ZERO harsh colored lines!)
    c.strokeStyle = rgb(state.glow, layer === 3 ? 0.08 : layer === 2 ? 0.07 : 0.045);
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= w; x += stepX * 2) {
      const y = sereneHillY(layer, x / Math.max(1, w), h, curSec, state.tension);
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();

    // Painterly valley mist strata separating each mountain plane
    if (layer >= 1) {
      const mistY = h * (0.48 + (3 - layer) * 0.095);
      const mist = c.createLinearGradient(0, mistY - 40, 0, mistY + 44);
      mist.addColorStop(0, rgb(state.glow, 0));
      mist.addColorStop(0.5, rgb(state.glow, layer === 2 ? 0.085 : 0.062));
      mist.addColorStop(1, rgb(state.glow, 0));
      c.fillStyle = mist;
      c.fillRect(0, mistY - 40, w, 84);
    }

    // Curated, balanced landmarks anchored smoothly on their hill ridges (directly honoring concept art!)
    if (layer === 2) {
      // Hilltop Chapel (or Ruin) + companion cypress grove on the iconic right-center crest
      const chapU = isMobile ? 0.72 : 0.685;
      const cx = chapU * w;
      const cy = sereneHillY(2, chapU, h, curSec, state.tension);
      const crestHero: WorldProfile['flora'][number] = hasChapel ? 'chapel' : hasRuin ? 'ruin' : hasCottage ? 'chapel' : treeKind;
      drawLandmark(c, crestHero, cx, cy + 2, zScale * 0.88, col, state.glow, 0.5, moonX);
      // Companion slender cypresses beside the chapel
      for (const [du, sz] of [[0.036, 0.72], [0.052, 0.58], [-0.038, 0.62]]) {
        const tx = (chapU + du) * w;
        const ty = sereneHillY(2, chapU + du, h, curSec, state.tension);
        drawLandmark(c, treeKind, tx, ty + 2, zScale * sz, col, state.glow, 0.4 + Math.abs(du) * 5, moonX);
      }
      // Distant cypress cluster on left horizon behind the ribbons (matching concept art!)
      if (!isMobile) {
        for (const [lu, sz] of [[0.072, 0.82], [0.092, 0.68], [0.112, 0.56]]) {
          const tx = lu * w;
          const ty = sereneHillY(2, lu, h, curSec, state.tension);
          drawLandmark(c, treeKind, tx, ty + 2, zScale * sz, col, state.glow, 0.5, moonX);
        }
      }
    } else if (layer === 1) {
      // Warm Lantern-Lit Cottage + Weeping Willows & Cypresses on the mid-foreground ridge
      const cotU = isMobile ? 0.78 : 0.81;
      const cx = cotU * w;
      const cy = sereneHillY(1, cotU, h, curSec, state.tension);
      if (hasCottage || hasChapel || !hasRuin) {
        drawLandmark(c, 'cottage', cx, cy + 3, zScale * 0.96, col, state.glow, 0.6, moonX);
      } else {
        drawLandmark(c, 'ruin', cx, cy + 3, zScale * 0.96, col, state.glow, 0.6, moonX);
      }
      // Weeping willow & cypress framing the cottage
      if (!isMobile) {
        const wx1 = (cotU - 0.088) * w;
        const wy1 = sereneHillY(1, cotU - 0.088, h, curSec, state.tension);
        drawLandmark(c, hasWillow ? 'willow' : 'oak', wx1, wy1 + 4, zScale * 0.94, col, state.glow, 0.45, moonX);

        const tx1 = (cotU - 0.042) * w;
        const ty1 = sereneHillY(1, cotU - 0.042, h, curSec, state.tension);
        drawLandmark(c, treeKind, tx1, ty1 + 4, zScale * 0.92, col, state.glow, 0.62, moonX);

        const wx2 = (cotU + 0.075) * w;
        const wy2 = sereneHillY(1, cotU + 0.075, h, curSec, state.tension);
        drawLandmark(c, hasWillow ? 'willow' : 'oak', wx2, wy2 + 4, zScale * 0.98, col, state.glow, 0.7, moonX);

        const tx2 = (cotU + 0.125) * w;
        const ty2 = sereneHillY(1, cotU + 0.125, h, curSec, state.tension);
        drawLandmark(c, treeKind, tx2, ty2 + 4, zScale * 1.08, col, state.glow, 0.78, moonX);

        // Subtle mid-valley cypresses gently drifting with slow parallax
        const midU = wrapU(0.62, 0.0007);
        if (midU > 0.44 && midU < 0.70) {
          const my = sereneHillY(1, midU, h, curSec, state.tension);
          drawLandmark(c, treeKind, midU * w, my + 2, zScale * 0.68, col, state.glow, 0.3, moonX);
        }
      }
    } else if (layer === 0) {
      // Shimmering Moonlit Valley Pond nestled serenely in the foreground hollow above the Theory card!
      const poolU = isMobile ? 0.64 : 0.64;
      const px = poolU * w;
      const py = Math.min(h * (isMobile ? 0.72 : 0.725), sereneHillY(0, poolU, h, curSec, state.tension) + 4 * zScale);
      drawLandmark(c, 'pool', px, py, zScale * 1.04, col, state.glow, 0.65, moonX);
    }
  }

  // 4. Four Muted, Low-Saturation Atmospheric Voice-Leading Ribbons (Left ~42% of Canvas -> Mist Fade!)
  // Directly honors user preference: calm, understated monochrome/muted tones, NEVER loud or neon!
  const ribbonCols: Rgb[] = [
    [152, 180, 178], // Bottom voice (Sub / Bass): soft mist-sage
    [176, 172, 198], // 2nd voice (Harmonium / Tenor): muted slate-lavender
    [214, 198, 170], // 3rd voice (Felt Piano / Alto): warm pale champagne
    [232, 228, 220], // Top voice (Strings / Soprano): soft pearl ivory
  ];

  // Smoothly update normalized ribbon contours across the left ~48% of the canvas
  const ribbonMaxX = isMobile ? Math.min(w * 0.62, nowX + 190) : Math.min(w * 0.48, nowX + 340);
  for (let k = 0; k < 4; k++) {
    const arr = state.ribbonOffset[k];
    for (let i = 0; i < RIBBON_SAMPLES; i++) {
      const x = (i / (RIBBON_SAMPLES - 1)) * ribbonMaxX;
      const t = curSec + (x - nowX) / pxPerSec;
      const targetOff = sampleRibbonOffset(evening, k, t);
      arr[i] = state.initialized ? lerp(arr[i], targetOff, ribbonAlpha) : targetOff;
    }
  }
  state.initialized = true;

  // Compute balanced, non-overlapping vertical lane anchors matching the desktop concept art!
  const laneTop = h * (isMobile ? 0.34 : 0.34);
  const laneBot = h * (isMobile ? 0.78 : 0.71);
  const laneBaseY = [0, 1, 2, 3].map((k) => lerp(laneBot, laneTop, k / 3));
  const ribbonAmp = isMobile ? 9 : 13;

  const ribbonYAtX = (k: number, x: number): number => {
    const fx = clamp((x / Math.max(1, ribbonMaxX)) * (RIBBON_SAMPLES - 1), 0, RIBBON_SAMPLES - 1);
    const i0 = Math.floor(fx);
    const i1 = Math.min(RIBBON_SAMPLES - 1, i0 + 1);
    const off = lerp(state.ribbonOffset[k][i0], state.ribbonOffset[k][i1], fx - i0);
    // Gentle swell rising slightly as the ribbon approaches the playhead, then tapering smoothly into mist
    const playBell = Math.exp(-Math.pow((x - nowX) / (isMobile ? 52 : 95), 2));
    return laneBaseY[k] - off * ribbonAmp - playBell * (isMobile ? 5 : 8);
  };

  // Subtle horizontal fade ribbon strokes + delicate overtone resonance arch at playhead
  for (let k = 3; k >= 0; k--) {
    const col = ribbonCols[k];
    const grad = c.createLinearGradient(0, 0, ribbonMaxX, 0);
    const pNow = clamp(nowX / Math.max(1, ribbonMaxX), 0.1, 0.85);
    grad.addColorStop(0, rgb(col, 0.16));
    grad.addColorStop(pNow, rgb(col, 0.68));
    grad.addColorStop(Math.min(0.92, pNow + 0.38), rgb(col, 0.22));
    grad.addColorStop(1, rgb(col, 0));

    c.strokeStyle = grad;
    c.lineWidth = k === 3 ? 1.55 : 1.3;
    c.beginPath();
    for (let i = 0; i < RIBBON_SAMPLES; i++) {
      const x = (i / (RIBBON_SAMPLES - 1)) * ribbonMaxX;
      const y = ribbonYAtX(k, x);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();

    // Translucent resonant overtone arch right over the playhead bead (matching concept art!)
    const haloSpan = isMobile ? 48 : 88;
    c.save();
    c.beginPath();
    for (let dx = -haloSpan; dx <= haloSpan; dx += 4) {
      const px = nowX + dx;
      if (px < 0 || px > ribbonMaxX) continue;
      const bell = Math.exp(-Math.pow(dx / (haloSpan * 0.42), 2));
      const py = ribbonYAtX(k, px) - bell * (isMobile ? 8 : 13);
      if (dx === -haloSpan) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.strokeStyle = rgb(col, 0.30);
    c.lineWidth = 1.1;
    c.stroke();
    c.restore();
  }

  // Subtle whisper-soft vertical moonbeams for upcoming Cadence Arrivals / Pivot Bridges (restrained!)
  for (const ch of evening.chords) {
    if (!ch.isArrival && !ch.isPivot) continue;
    const x0 = nowX + (ch.at - curSec) * pxPerSec;
    if (x0 < nowX - 20 || x0 > w + 20) continue;
    const u = clamp(x0 / Math.max(1, w), 0, 1);
    const hillTop = sereneHillY(2, u, h, curSec, state.tension);
    const col: Rgb = ch.isPivot ? [190, 180, 212] : state.glow;
    const beam = c.createLinearGradient(0, hillTop - 64, 0, hillTop + 18);
    beam.addColorStop(0, rgb(col, 0));
    beam.addColorStop(0.65, rgb(col, 0.14));
    beam.addColorStop(1, rgb(col, 0));
    c.fillStyle = beam;
    c.fillRect(x0 - 8, hillTop - 64, 16, 82);
  }

  // 5. Crisp Vertical Ivory Playhead + Breathing Hold-Chord Aura + Interactive Instrument Medallions
  if (state.holdAlpha > 0.01) {
    const pulse = 0.72 + 0.28 * Math.sin(liveClock * 1.15);
    const hw = 44 * pulse;
    const hg = c.createLinearGradient(nowX - hw, 0, nowX + hw, 0);
    hg.addColorStop(0, rgb(state.glow, 0));
    hg.addColorStop(0.5, rgb(state.glow, 0.18 * state.holdAlpha * pulse));
    hg.addColorStop(1, rgb(state.glow, 0));
    c.fillStyle = hg;
    c.fillRect(nowX - hw, h * 0.05, hw * 2, h * 0.9);
  }

  const pg = c.createLinearGradient(0, h * 0.04, 0, h * 0.96);
  pg.addColorStop(0, 'rgba(255,250,240,0)');
  pg.addColorStop(0.14, state.holdAlpha > 0.3 ? 'rgba(236,210,152,0.88)' : 'rgba(244,239,230,0.68)');
  pg.addColorStop(0.88, state.holdAlpha > 0.3 ? 'rgba(236,210,152,0.78)' : 'rgba(244,239,230,0.60)');
  pg.addColorStop(1, 'rgba(255,250,240,0)');
  c.strokeStyle = pg;
  c.lineWidth = 1.25 + state.holdAlpha * 0.6;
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
  const ridgeVoices = [...activeVoices].reverse();

  const topBound = h * 0.24;
  const botBound = h * (isMobile ? 0.84 : 0.72);
  const minGap = isMobile ? 42 : 66;
  const targetYs = [0, 1, 2, 3].map((k) => clamp(ribbonYAtX(k, nowX), topBound, botBound));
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
    state.badgeY[k] = state.badgeY[k] === 0 ? clampedY : lerp(state.badgeY[k], clampedY, alpha * 1.6);
  }

  state.medallions = [];

  for (let k = 0; k < 4; k++) {
    const y = state.badgeY[k];
    const vk = ridgeVoices[k];
    const isMuted = !!mutedVoices?.has(vk);
    const isHovered = hoveredVoice === vk;
    const liveAmp = isMuted ? 0 : voiceLevels[vk] ?? 0;
    const meta = VOICE_META[vk];
    const col = ribbonCols[k];

    // Soft pearl playhead bead
    const beadGlow = c.createRadialGradient(nowX, y, 1, nowX, y, 10 + liveAmp * 4);
    beadGlow.addColorStop(0, isMuted ? 'rgba(200,206,216,0.40)' : '#fffdf8');
    beadGlow.addColorStop(0.38, rgb(col, isMuted ? 0.18 : 0.65));
    beadGlow.addColorStop(1, rgb(col, 0));
    c.fillStyle = beadGlow;
    c.beginPath();
    c.arc(nowX, y, 10 + liveAmp * 4, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = isMuted ? 'rgba(180,188,204,0.42)' : '#faf6ee';
    c.beginPath();
    c.arc(nowX, y, 3.0 + liveAmp * 0.9, 0, Math.PI * 2);
    c.fill();

    if (!isMobile) {
      const mx = nowX + 34;
      const mr = 17.5;
      state.medallions.push({ voice: vk, x: mx, y, w: mr, h: mr, isCircle: true });

      c.fillStyle = isHovered ? 'rgba(24,32,50,0.86)' : 'rgba(13,18,30,0.66)';
      c.beginPath();
      c.arc(mx, y, mr, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = isMuted
        ? 'rgba(160,170,188,0.24)'
        : rgb(col, isHovered ? 0.86 : 0.28 + liveAmp * 0.44);
      c.lineWidth = isHovered ? 1.6 : 1.15;
      c.stroke();

      drawVoiceIcon(c, vk, mx, y, isMuted ? 'rgba(160,170,188,0.38)' : rgb(col, 0.92));

      if (isMuted) {
        c.strokeStyle = 'rgba(217,146,112,0.80)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(mx - 10, y - 10);
        c.lineTo(mx + 10, y + 10);
        c.stroke();
      }

      c.font = '500 12px "Outfit Variable", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.fillStyle = isMuted ? 'rgba(160,170,188,0.52)' : 'rgba(238,233,224,0.88)';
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

      c.fillStyle = isMuted ? 'rgba(14,19,31,0.55)' : 'rgba(14,19,31,0.74)';
      c.beginPath();
      c.roundRect(bx, y - bh * 0.5, bw, bh, 9);
      c.fill();
      c.strokeStyle = isMuted ? 'rgba(217,146,112,0.38)' : rgb(col, 0.24 + liveAmp * 0.42);
      c.lineWidth = 1;
      c.stroke();

      c.fillStyle = isMuted ? 'rgba(170,178,194,0.55)' : '#f2ede4';
      c.fillText(meta.short, bx + 10, y - 5);

      const litDots = isMuted ? 0 : Math.max(1, Math.round((curStop.mix[vk] * 0.65 + liveAmp * 0.45) * 5));
      for (let dIdx = 0; dIdx < 5; dIdx++) {
        c.fillStyle = dIdx < litDots ? rgb(col, 0.86) : 'rgba(242,237,228,0.16)';
        c.beginPath();
        c.arc(bx + 12 + dIdx * 8, y + 8, 2.0, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  // 6. Tactile Linen Paper Grain Overlay (eliminates 8-bit sky banding!)
  const tile = getGrainTile();
  if (tile) {
    const pat = c.createPattern(tile, 'repeat');
    if (pat) {
      c.fillStyle = pat;
      c.fillRect(0, 0, w, h);
    }
  }
}
