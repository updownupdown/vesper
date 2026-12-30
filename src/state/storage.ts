/**
 * Deterministic Shareable Composition URL Hash + Private Local "Moments That Moved Me" Preference Learner.
 */
import { clamp, type CadenceStyle, type ModeKey, type VoicingStyle } from '../audio/core/model';
import { ATLAS_HEIGHT, ATLAS_WIDTH, WORLDS } from '../audio/core/worlds';

export interface SavedState {
  homeX: number;
  homeY: number;
  wanderRadius: number;
  seed: number;
  gravityBias: number;
  suspensionBias: number;
  chromaticBias: number;
  cadenceStyle: CadenceStyle;
  voicingStyle: VoicingStyle;
  modeOverride: ModeKey | 'auto';
  paceScale: number;
}

export interface LovedMoment {
  id: string;
  savedAt: number;
  title: string;
  chordSymbol: string;
  tag: string;
  homeX: number;
  homeY: number;
  seed: number;
  gravity: number;
  chromaticism: number;
  suspensionRate: number;
}

const STATE_KEY = 'vesper.state.v3';
const MOMENTS_KEY = 'vesper.moments.v1';

const VALID_MODES = new Set<string>(['auto', 'aeolian', 'dorian', 'mixolydian', 'lydian', 'ionian', 'phrygian']);
const VALID_CADENCES = new Set<string>(['auto', 'open-plagal', 'classical', 'suspended']);
const VALID_VOICINGS = new Set<string>(['auto', 'open', 'close', 'ethereal', 'drop2']);

export const DEFAULT_STATE: SavedState = {
  homeX: WORLDS[0].x, // Midnight Felt
  homeY: WORLDS[0].y,
  wanderRadius: 0.42,
  seed: 1042,
  gravityBias: 0.66,
  suspensionBias: 0.55,
  chromaticBias: 0.50,
  cadenceStyle: 'auto',
  voicingStyle: 'auto',
  modeOverride: 'auto',
  paceScale: 1.0,
};

/** Parses shareable URL hash if present, else localStorage. */
export function loadInitialState(): SavedState {
  if (typeof window !== 'undefined' && window.location.hash.length > 2) {
    const p = new URLSearchParams(window.location.hash.slice(1));
    const x = Number(p.get('x'));
    const y = Number(p.get('y'));
    const w = Number(p.get('w'));
    const s = Number(p.get('s'));
    const g = Number(p.get('g'));
    const su = Number(p.get('su'));
    const ch = Number(p.get('ch'));
    const cs = p.get('cs') ?? 'auto';
    const vo = p.get('vo') ?? 'auto';
    const m = p.get('m') ?? 'auto';
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(s)) {
      return {
        homeX: clamp(Math.round(x), 30, ATLAS_WIDTH - 30),
        homeY: clamp(Math.round(y), 30, ATLAS_HEIGHT - 30),
        wanderRadius: Number.isFinite(w) ? clamp(w, 0, 1) : DEFAULT_STATE.wanderRadius,
        seed: Math.max(1, Math.floor(s)),
        gravityBias: Number.isFinite(g) ? clamp(g, 0, 1) : DEFAULT_STATE.gravityBias,
        suspensionBias: Number.isFinite(su) ? clamp(su, 0, 1) : DEFAULT_STATE.suspensionBias,
        chromaticBias: Number.isFinite(ch) ? clamp(ch, 0, 1) : DEFAULT_STATE.chromaticBias,
        cadenceStyle: VALID_CADENCES.has(cs) ? (cs as CadenceStyle) : 'auto',
        voicingStyle: VALID_VOICINGS.has(vo) ? (vo as VoicingStyle) : 'auto',
        modeOverride: VALID_MODES.has(m) ? (m as ModeKey | 'auto') : 'auto',
        paceScale: 1.0,
      };
    }
  }
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedState>;
      return {
        ...DEFAULT_STATE,
        ...parsed,
        homeX: clamp(Number(parsed.homeX ?? DEFAULT_STATE.homeX), 30, ATLAS_WIDTH - 30),
        homeY: clamp(Number(parsed.homeY ?? DEFAULT_STATE.homeY), 30, ATLAS_HEIGHT - 30),
        wanderRadius: clamp(Number(parsed.wanderRadius ?? DEFAULT_STATE.wanderRadius), 0, 1),
        gravityBias: clamp(Number(parsed.gravityBias ?? DEFAULT_STATE.gravityBias), 0, 1),
        suspensionBias: clamp(Number(parsed.suspensionBias ?? DEFAULT_STATE.suspensionBias), 0, 1),
        chromaticBias: clamp(Number(parsed.chromaticBias ?? DEFAULT_STATE.chromaticBias), 0, 1),
        cadenceStyle: VALID_CADENCES.has(String(parsed.cadenceStyle)) ? (parsed.cadenceStyle as CadenceStyle) : 'auto',
        voicingStyle: VALID_VOICINGS.has(String(parsed.voicingStyle)) ? (parsed.voicingStyle as VoicingStyle) : 'auto',
        paceScale: clamp(Number(parsed.paceScale ?? 1.0), 0.65, 1.6),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_STATE };
}

export function persistState(s: SavedState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(s));
  } catch {
    // Ignore
  }
}

export function buildShareUrl(s: SavedState): string {
  const hash = `#x=${Math.round(s.homeX)}&y=${Math.round(s.homeY)}&w=${s.wanderRadius.toFixed(2)}&s=${s.seed}&g=${s.gravityBias.toFixed(2)}&su=${s.suspensionBias.toFixed(2)}&ch=${s.chromaticBias.toFixed(2)}&cs=${s.cadenceStyle}&vo=${s.voicingStyle}&m=${s.modeOverride}`;
  return `${window.location.origin}${window.location.pathname}${hash}`;
}

export function loadMoments(): LovedMoment[] {
  try {
    const raw = localStorage.getItem(MOMENTS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(0, 24) : [];
  } catch {
    return [];
  }
}

export function saveMoment(m: LovedMoment): LovedMoment[] {
  const list = [m, ...loadMoments().filter((x) => x.id !== m.id)].slice(0, 24);
  try {
    localStorage.setItem(MOMENTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
  return list;
}

export function removeMoment(id: string): LovedMoment[] {
  const list = loadMoments().filter((x) => x.id !== id);
  try {
    localStorage.setItem(MOMENTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
  return list;
}

/** Computes a subtle personal HarmonicDNA bias from the user's bookmarked "Moments That Moved Me". */
export function computeTasteBias(moments: LovedMoment[]): { chromaticDelta: number; suspensionDelta: number; gravityDelta: number } {
  if (moments.length < 2) return { chromaticDelta: 0, suspensionDelta: 0, gravityDelta: 0 };
  const avgC = moments.reduce((s, m) => s + m.chromaticism, 0) / moments.length;
  const avgS = moments.reduce((s, m) => s + m.suspensionRate, 0) / moments.length;
  const avgG = moments.reduce((s, m) => s + m.gravity, 0) / moments.length;
  return {
    chromaticDelta: clamp((avgC - 0.35) * 0.25, -0.12, 0.14),
    suspensionDelta: clamp((avgS - 0.65) * 0.22, -0.1, 0.12),
    gravityDelta: clamp((avgG - 0.65) * 0.2, -0.1, 0.12),
  };
}
