/**
 * Core framework-free music theory, generative grammar, emotional arc, and acoustic space types.
 */

export type ModeKey = 'aeolian' | 'dorian' | 'mixolydian' | 'lydian' | 'ionian' | 'phrygian';

export type FormArchetype = 'aaba' | 'arch' | 'period' | 'ostinato' | 'sentence';

export type CadenceKind = 'half' | 'deceptive' | 'plagal' | 'authentic' | 'open';

export type CadenceStyle = 'auto' | 'open-plagal' | 'classical' | 'suspended';

export type VoicingStyle = 'auto' | 'open' | 'close' | 'ethereal' | 'drop2';

export type HarmonicFunction =
  | 'T'
  | 'T_EXT'
  | 'PD'
  | 'D_MODAL'
  | 'D_STRONG'
  | 'MEDIANT'
  | 'PEDAL';

export type VoiceKey =
  | 'piano'
  | 'strings'
  | 'harmonium'
  | 'pipeOrgan'
  | 'clarinet'
  | 'steelpan'
  | 'glass'
  | 'wood'
  | 'sub';

export interface HarmonicDNA {
  mode: ModeKey;
  /** 0 = drone stillness, 1 = rich functional harmonic pull. */
  gravity: number;
  /** Probability of raised-leading-tone V at major climaxes (0..1). */
  leadingTone: number;
  /** Probability of Neo-Riemannian chromatic mediants / modal mixture at peaks (0..1). */
  chromaticism: number;
  /** Probability of tonic/dominant pedal points (0..1). */
  pedalBias: number;
  /** Probability of mid-chord 4-3 / 9-8 suspensions prepared from previous chord (0..1). */
  suspensionRate: number;
  /** Richness of add9 / maj7 / m9 extensions (0..1). */
  extensionRichness: number;
  /** Base seconds per chord before harmonic-rhythm shaping. */
  baseSec: number;
  form: FormArchetype;
  /** Enables Arvo Pärt M-voice / T-voice Tintinnabuli counterpoint on compatible worlds. */
  tintinnabuli: number;
  /** Enables subtle 3-against-2 hemiola phrasing on piano/mallet builds. */
  hemiola: number;
}

export interface RoomSpace {
  preset: 'chamber' | 'hall' | 'cathedral' | 'vault';
  decay: number;
  erMix: number;
  wet: number;
  shimmer: number;
  dampHz: number;
  echoMix: number;
  tapeWarmth: number;
  tapeWow: number;
}

export type Rgb = [number, number, number];

export interface WorldPalette {
  skyTop: Rgb;
  skyBot: Rgb;
  glow: Rgb;
  hills: [Rgb, Rgb, Rgb, Rgb];
  accentHex: string;
}

export interface WorldProfile {
  id: string;
  name: string;
  short: string;
  subtitle: string;
  lineage: string;
  /** Coordinates on the 1000x700 Topographic Harmonic Atlas. */
  x: number;
  y: number;
  tonic: number;
  dna: HarmonicDNA;
  mix: Record<VoiceKey, number>;
  space: RoomSpace;
  palette: WorldPalette;
  /** Silhouetted landmarks native to this landscape biome. */
  flora: Array<'chapel' | 'cottage' | 'cypress' | 'pine' | 'willow' | 'ruin' | 'oak' | 'pool' | 'stones'>;
  /** Seconds of intentional negative-space breath before stripped coda. */
  breathSec: number;
}

export interface SuspensionSpec {
  kind: '4–3 Suspension' | '9–8 Suspension';
  heldPc: number;
  resolvePc: number;
  resolveAt: number;
}

export interface GrammarChord {
  tonic: number;
  modeKey: ModeKey;
  /** Root relative to tonic (0..11). */
  root: number;
  /** Bass relative to tonic (0..11). */
  bass: number;
  relNotes: number[];
  /** Absolute pitch classes 0..11. */
  pcs: number[];
  bassPc: number;
  quality: 'm' | 'M' | 'sus2' | 'hdim';
  ext: number[];
  fn: HarmonicFunction;
  tension: number;
  brightness: number;
  roman: string;
  label: string;
  inversion?: boolean;
  isMediant?: boolean;
  isPivot?: boolean;
  pivotToTonic?: number;
  pivotToMode?: ModeKey;
  pedalHeld?: boolean;
  /** Applied secondary dominant target roots (relative to tonic) for strict resolution. */
  resolvesToRoots?: number[];
}

export interface FormSection {
  key: string;
  label: string;
  chords: number;
  cadence: CadenceKind;
  d0: number;
  d1: number;
  t0: number;
  t1: number;
  i0: number;
  i1: number;
  motifOp: 'hint' | 'state' | 'sequence' | 'climax' | 'callback' | 'bridge' | 'fade';
  breathBefore?: boolean;
  isPivot?: boolean;
  start: number;
  end: number;
  stopIndex: number;
}

export interface ComposedChord extends GrammarChord {
  index: number;
  stopIndex: number;
  at: number;
  dur: number;
  symbol: string;
  /** 4-voice smooth voicing [bass, tenor, alto, soprano] obeying Lower-Interval Limits. */
  voicing: [number, number, number, number];
  vlDist: number;
  density: number;
  targetTension: number;
  intimacy: number;
  sectionKey: string;
  sectionLabel: string;
  cadence: CadenceKind | null;
  suspension: SuspensionSpec | null;
  isArrival: boolean;
  rubato: number;
  motifOp: FormSection['motifOp'];
  tag: string;
  why: string;
  /** Distance from tonic on circle of fifths (0..6), driving lunar shadow phase. */
  away: number;
}

export interface ComposedNote {
  t: number;
  midi: number;
  dur: number;
  vel: number;
  isApex: boolean;
  chordIdx: number;
  /** 'lead' = primary melody voice; 'answer' = lower chamber call-and-response counter-melody. */
  role?: 'lead' | 'answer';
  /** Optional Arvo Pärt Tintinnabuli accompanying triad tone. */
  tintinnabuliMidi?: number;
}

export interface MotifCell {
  id: number;
  steps: number[];
}

export interface JourneyStop {
  index: number;
  x: number;
  y: number;
  title: string;
  subtitle: string;
  tonic: number;
  dna: HarmonicDNA;
  mix: Record<VoiceKey, number>;
  space: RoomSpace;
  palette: WorldPalette;
  flora: WorldProfile['flora'];
  breathSec: number;
  startSec: number;
  endSec: number;
  weights: Array<{ id: string; w: number }>;
}

export interface CriticReport {
  vlAvg: number;
  arcCorr: number;
  cadRate: number;
  melStepPct: number;
  lilCompliancePct: number;
  unique4GramPct: number;
  suspCount: number;
  mediantCount: number;
  pivotCount: number;
}

export interface ComposedEvening {
  seed: number;
  homeX: number;
  homeY: number;
  wanderRadius: number;
  stops: JourneyStop[];
  sections: FormSection[];
  chords: ComposedChord[];
  melody: ComposedNote[];
  motif: MotifCell;
  totalSec: number;
  critic: CriticReport;
  isSleepCoda: boolean;
  movementCount?: number;
}

// ---- Deterministic PRNG & Pure Helpers ----

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mod = (n: number, m = 12): number => ((n % m) + m) % m;
export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (t: number): number => {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
};
export const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

export const MODE_SPECS: Record<ModeKey, { name: string; scale: number[]; minor: boolean }> = {
  aeolian: { name: 'Aeolian', scale: [0, 2, 3, 5, 7, 8, 10], minor: true },
  dorian: { name: 'Dorian', scale: [0, 2, 3, 5, 7, 9, 10], minor: true },
  mixolydian: { name: 'Mixolydian', scale: [0, 2, 4, 5, 7, 9, 10], minor: false },
  lydian: { name: 'Lydian', scale: [0, 2, 4, 6, 7, 9, 11], minor: false },
  ionian: { name: 'Major', scale: [0, 2, 4, 5, 7, 9, 11], minor: false },
  phrygian: { name: 'Phrygian', scale: [0, 1, 3, 5, 7, 8, 10], minor: true },
};

const NOTE_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const NOTE_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const SHARP_MINOR_TONICS = new Set([4, 6, 11]); // E, F#, B minor/Dorian use sharps; A, D, G, C, F use flats
const SHARP_MAJOR_TONICS = new Set([2, 4, 6, 7, 9, 11]);

/** Textbook-accurate enharmonic note spelling by tonic and mode. */
export function noteName(pc: number, tonic: number, modeKey: ModeKey = 'aeolian'): string {
  const isMinor = MODE_SPECS[modeKey]?.minor ?? true;
  const useSharps = isMinor ? SHARP_MINOR_TONICS.has(mod(tonic)) : SHARP_MAJOR_TONICS.has(mod(tonic));
  return (useSharps ? NOTE_SHARP : NOTE_FLAT)[mod(pc)];
}

export function keyLabel(tonic: number, modeKey: ModeKey): string {
  return `${noteName(tonic, tonic, modeKey)} ${MODE_SPECS[modeKey].name}`;
}

export function circleOfFifthsDistance(rootRelToTonic: number): number {
  const f = mod(rootRelToTonic * 7);
  return Math.min(f, 12 - f);
}
