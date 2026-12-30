/**
 * Eight curated Anchor Soundworlds on the 1000x700 Topographic Harmonic Atlas.
 *
 * Blending ANY coordinate (x, y) interpolates HarmonicDNA rules, acoustic mix,
 * room acoustics, and visual palette cleanly — never merging scraped chroma arrays.
 */
import {
  clamp,
  lerp,
  mulberry32,
  type HarmonicDNA,
  type Rgb,
  type RoomSpace,
  type VoiceKey,
  type WorldPalette,
  type WorldProfile,
} from './model';

export const ATLAS_WIDTH = 1000;
export const ATLAS_HEIGHT = 700;

export const VOICE_KEYS: VoiceKey[] = [
  'piano',
  'strings',
  'harmonium',
  'pipeOrgan',
  'clarinet',
  'steelpan',
  'glass',
  'wood',
  'sub',
];

export const VOICE_META: Record<VoiceKey, { label: string; short: string; color: string; hint: string }> = {
  piano: { label: 'Felt Piano', short: 'Felt Piano', color: '#e8d4ae', hint: 'Soft Osiris grand with sympathetic strings & pedal foley' },
  strings: { label: 'Chamber Strings', short: 'Strings', color: '#d8b778', hint: 'Cello, viola & violins with delayed vibrato bloom' },
  harmonium: { label: 'Bellows Harmonium', short: 'Harmonium', color: '#b89ec9', hint: 'Warm free-reed chest swell & bellows air' },
  pipeOrgan: { label: 'Quiet Pipe Organ', short: 'Pipe Organ', color: '#8fa5cc', hint: 'Soft church manual & pedal flue pipes' },
  clarinet: { label: 'Tape Clarinet', short: 'Clarinet', color: '#7bbab2', hint: 'Breathy woodwind swells with warm tape drift' },
  steelpan: { label: 'Orbital Steelpan', short: 'Steelpan', color: '#7cc6d6', hint: 'Mellow rubber-mallet tenor pan & dotted echo' },
  glass: { label: 'Bowed Glass', short: 'Glass', color: '#a8d5e5', hint: 'Ethereal bowed wine glass & vibraphone shimmer' },
  wood: { label: 'Hollow Wood', short: 'Hollow Wood', color: '#c99b72', hint: 'Rosewood marimba & dry cavern xylophone' },
  sub: { label: 'Deep Sub', short: 'Deep Sub', color: '#7d90b8', hint: 'Warm fundamental floor obeying lower-interval limits' },
};

export const WORLDS: WorldProfile[] = [
  {
    id: 'midnight-felt',
    name: 'Midnight Felt',
    short: 'Felt',
    subtitle: 'Intimate felt piano, open-10th left hand & warm cello glow',
    lineage: 'Joep Beving · Goldmund · Dustin O’Halloran',
    x: 475,
    y: 205,
    tonic: 9, // A Aeolian
    dna: {
      mode: 'aeolian',
      gravity: 0.84,
      leadingTone: 0.52,
      chromaticism: 0.28,
      pedalBias: 0.22,
      suspensionRate: 0.68,
      extensionRichness: 0.74,
      baseSec: 6.2,
      form: 'aaba',
      tintinnabuli: 0.0,
      hemiola: 0.55,
    },
    mix: { piano: 0.94, strings: 0.44, harmonium: 0.0, pipeOrgan: 0.14, clarinet: 0.0, steelpan: 0.0, glass: 0.0, wood: 0.0, sub: 0.36 },
    space: { preset: 'chamber', decay: 4.2, erMix: 0.46, wet: 0.36, shimmer: 0.05, dampHz: 2600, echoMix: 0.08, tapeWarmth: 0.24, tapeWow: 0.18 },
    palette: {
      skyTop: [12, 16, 28],
      skyBot: [36, 36, 48],
      glow: [236, 200, 138],
      hills: [[17, 21, 33], [26, 31, 45], [37, 42, 58], [49, 55, 73]],
      accentHex: '#e8d4ae',
    },
    flora: ['cottage', 'oak', 'willow', 'pool', 'cypress'],
    breathSec: 2.4,
  },
  {
    id: 'cathedral-vespers',
    name: 'Cathedral Vespers',
    short: 'Cathedral',
    subtitle: 'Stone-vault strings, harmonium & Arvo Pärt tintinnabuli',
    lineage: 'A Winged Victory for the Sullen · Max Richter',
    x: 205,
    y: 235,
    tonic: 2, // D Dorian
    dna: {
      mode: 'dorian',
      gravity: 0.72,
      leadingTone: 0.22,
      chromaticism: 0.60,
      pedalBias: 0.46,
      suspensionRate: 0.72,
      extensionRichness: 0.66,
      baseSec: 7.8,
      form: 'arch',
      tintinnabuli: 0.72,
      hemiola: 0.25,
    },
    mix: { piano: 0.30, strings: 0.92, harmonium: 0.56, pipeOrgan: 0.34, clarinet: 0.0, steelpan: 0.0, glass: 0.22, wood: 0.0, sub: 0.50 },
    space: { preset: 'cathedral', decay: 7.0, erMix: 0.36, wet: 0.54, shimmer: 0.24, dampHz: 2200, echoMix: 0.12, tapeWarmth: 0.20, tapeWow: 0.22 },
    palette: {
      skyTop: [13, 17, 31],
      skyBot: [47, 42, 48],
      glow: [228, 186, 120],
      hills: [[18, 20, 31], [29, 32, 46], [42, 46, 62], [56, 60, 78]],
      accentHex: '#d8b778',
    },
    flora: ['chapel', 'cypress', 'ruin', 'pool', 'pine'],
    breathSec: 3.0,
  },
  {
    id: 'low-orbit',
    name: 'Low Orbit',
    short: 'Orbit',
    subtitle: 'Rubber-mallet steelpan ostinato, bowed glass & deep sub',
    lineage: 'Cliff Martinez (Solaris) · Hammock (Columbus)',
    x: 825,
    y: 200,
    tonic: 6, // F# Aeolian
    dna: {
      mode: 'aeolian',
      gravity: 0.42,
      leadingTone: 0.0,
      chromaticism: 0.20,
      pedalBias: 0.88,
      suspensionRate: 0.58,
      extensionRichness: 0.78,
      baseSec: 8.8,
      form: 'ostinato',
      tintinnabuli: 0.0,
      hemiola: 0.35,
    },
    mix: { piano: 0.0, strings: 0.58, harmonium: 0.0, pipeOrgan: 0.0, clarinet: 0.0, steelpan: 0.90, glass: 0.64, wood: 0.18, sub: 0.76 },
    space: { preset: 'cathedral', decay: 6.8, erMix: 0.24, wet: 0.54, shimmer: 0.32, dampHz: 2900, echoMix: 0.48, tapeWarmth: 0.18, tapeWow: 0.16 },
    palette: {
      skyTop: [8, 16, 28],
      skyBot: [21, 43, 58],
      glow: [130, 210, 224],
      hills: [[11, 20, 32], [18, 32, 47], [27, 45, 63], [38, 59, 80]],
      accentHex: '#7cc6d6',
    },
    flora: ['pine', 'stones', 'pool', 'cypress'],
    breathSec: 2.6,
  },
  {
    id: 'stillwater-haze',
    name: 'Stillwater Haze',
    short: 'Stillwater',
    subtitle: 'Glacial Lydian string swells, quiet pipe organ & floating horizon',
    lineage: 'Stars of the Lid · Adam Wiltzie · Hammock',
    x: 245,
    y: 470,
    tonic: 3, // Eb Lydian
    dna: {
      mode: 'lydian',
      gravity: 0.36,
      leadingTone: 0.05,
      chromaticism: 0.24,
      pedalBias: 0.78,
      suspensionRate: 0.78,
      extensionRichness: 0.80,
      baseSec: 9.4,
      form: 'period',
      tintinnabuli: 0.35,
      hemiola: 0.0,
    },
    mix: { piano: 0.14, strings: 0.88, harmonium: 0.28, pipeOrgan: 0.66, clarinet: 0.22, steelpan: 0.0, glass: 0.48, wood: 0.0, sub: 0.54 },
    space: { preset: 'cathedral', decay: 7.8, erMix: 0.28, wet: 0.62, shimmer: 0.34, dampHz: 2100, echoMix: 0.18, tapeWarmth: 0.28, tapeWow: 0.28 },
    palette: {
      skyTop: [12, 18, 30],
      skyBot: [36, 46, 58],
      glow: [176, 204, 218],
      hills: [[15, 22, 34], [24, 34, 48], [35, 48, 65], [48, 63, 82]],
      accentHex: '#9dbcd0',
    },
    flora: ['willow', 'pool', 'ruin', 'oak'],
    breathSec: 3.4,
  },
  {
    id: 'tape-clarinet',
    name: 'Tape Clarinet',
    short: 'Clarinet',
    subtitle: 'Breathy woodwind phrases, soft felt chords & warm tape wow',
    lineage: 'Bing & Ruth · Stars of the Lid · Western Skies Motel',
    x: 755,
    y: 440,
    tonic: 7, // G Dorian
    dna: {
      mode: 'dorian',
      gravity: 0.66,
      leadingTone: 0.18,
      chromaticism: 0.32,
      pedalBias: 0.42,
      suspensionRate: 0.66,
      extensionRichness: 0.78,
      baseSec: 6.8,
      form: 'aaba',
      tintinnabuli: 0.0,
      hemiola: 0.20,
    },
    mix: { piano: 0.64, strings: 0.48, harmonium: 0.18, pipeOrgan: 0.22, clarinet: 0.88, steelpan: 0.0, glass: 0.16, wood: 0.0, sub: 0.40 },
    space: { preset: 'hall', decay: 5.2, erMix: 0.42, wet: 0.44, shimmer: 0.10, dampHz: 2400, echoMix: 0.22, tapeWarmth: 0.36, tapeWow: 0.34 },
    palette: {
      skyTop: [12, 20, 26],
      skyBot: [34, 50, 52],
      glow: [148, 204, 194],
      hills: [[15, 24, 29], [23, 36, 42], [33, 50, 56], [46, 66, 72]],
      accentHex: '#7bbab2',
    },
    flora: ['willow', 'cottage', 'pool', 'oak'],
    breathSec: 2.6,
  },
  {
    id: 'cavern-vault',
    name: 'Cavern Vault',
    short: 'Vault',
    subtitle: 'Phrygian pedals, hollow rosewood percussion & bowed metal',
    lineage: 'Robyn Miller (Riven) · Greg Haines',
    x: 410,
    y: 555,
    tonic: 0, // C Phrygian
    dna: {
      mode: 'phrygian',
      gravity: 0.44,
      leadingTone: 0.10,
      chromaticism: 0.48,
      pedalBias: 0.84,
      suspensionRate: 0.60,
      extensionRichness: 0.50,
      baseSec: 8.0,
      form: 'ostinato',
      tintinnabuli: 0.0,
      hemiola: 0.30,
    },
    mix: { piano: 0.12, strings: 0.42, harmonium: 0.54, pipeOrgan: 0.44, clarinet: 0.24, steelpan: 0.18, glass: 0.54, wood: 0.84, sub: 0.82 },
    space: { preset: 'vault', decay: 7.4, erMix: 0.48, wet: 0.58, shimmer: 0.14, dampHz: 1850, echoMix: 0.38, tapeWarmth: 0.22, tapeWow: 0.16 },
    palette: {
      skyTop: [14, 13, 24],
      skyBot: [39, 32, 52],
      glow: [184, 160, 214],
      hills: [[18, 16, 29], [28, 25, 42], [40, 36, 58], [54, 48, 76]],
      accentHex: '#b49cd9',
    },
    flora: ['ruin', 'stones', 'pine', 'pool'],
    breathSec: 2.8,
  },
  {
    id: 'sunlit-memory',
    name: 'Sunlit Memory',
    short: 'Memory',
    subtitle: 'Nostalgic felt piano, warm analog glow & gentle wooden pulse',
    lineage: 'Goldmund · The Dead Texan · Helios',
    x: 590,
    y: 525,
    tonic: 5, // F Major / Dorian warmth
    dna: {
      mode: 'ionian',
      gravity: 0.78,
      leadingTone: 0.25,
      chromaticism: 0.30,
      pedalBias: 0.34,
      suspensionRate: 0.70,
      extensionRichness: 0.76,
      baseSec: 6.0,
      form: 'sentence',
      tintinnabuli: 0.0,
      hemiola: 0.30,
    },
    mix: { piano: 0.88, strings: 0.62, harmonium: 0.14, pipeOrgan: 0.10, clarinet: 0.20, steelpan: 0.0, glass: 0.14, wood: 0.42, sub: 0.42 },
    space: { preset: 'hall', decay: 4.8, erMix: 0.44, wet: 0.40, shimmer: 0.12, dampHz: 2900, echoMix: 0.18, tapeWarmth: 0.38, tapeWow: 0.30 },
    palette: {
      skyTop: [19, 15, 24],
      skyBot: [60, 40, 46],
      glow: [236, 174, 134],
      hills: [[24, 19, 29], [37, 29, 41], [52, 41, 56], [68, 55, 72]],
      accentHex: '#d99270',
    },
    flora: ['cottage', 'oak', 'cypress', 'pool'],
    breathSec: 2.4,
  },
  {
    id: 'bellows-organ',
    name: 'Bellows Organ',
    short: 'Organ',
    subtitle: 'Mixolydian cathedral reeds, pipe organ & slow one-note shifts',
    lineage: 'A Winged Victory for the Sullen (Atomos) · Greg Haines',
    x: 340,
    y: 345,
    tonic: 7, // G Mixolydian
    dna: {
      mode: 'mixolydian',
      gravity: 0.62,
      leadingTone: 0.10,
      chromaticism: 0.48,
      pedalBias: 0.64,
      suspensionRate: 0.76,
      extensionRichness: 0.62,
      baseSec: 8.2,
      form: 'arch',
      tintinnabuli: 0.48,
      hemiola: 0.0,
    },
    mix: { piano: 0.28, strings: 0.78, harmonium: 0.88, pipeOrgan: 0.74, clarinet: 0.0, steelpan: 0.0, glass: 0.18, wood: 0.0, sub: 0.66 },
    space: { preset: 'cathedral', decay: 6.6, erMix: 0.40, wet: 0.50, shimmer: 0.18, dampHz: 2050, echoMix: 0.08, tapeWarmth: 0.26, tapeWow: 0.20 },
    palette: {
      skyTop: [14, 16, 26],
      skyBot: [46, 40, 44],
      glow: [224, 188, 138],
      hills: [[20, 21, 31], [32, 33, 45], [46, 47, 62], [62, 62, 78]],
      accentHex: '#c9a977',
    },
    flora: ['chapel', 'ruin', 'cypress', 'oak'],
    breathSec: 3.0,
  },
];

export function getWorldById(id: string): WorldProfile {
  return WORLDS.find((w) => w.id === id) ?? WORLDS[0];
}

function mixRgb(items: Array<{ c: Rgb; w: number }>): Rgb {
  let r = 0, g = 0, b = 0;
  for (const it of items) {
    r += it.c[0] * it.w;
    g += it.c[1] * it.w;
    b += it.c[2] * it.w;
  }
  return [Math.round(r), Math.round(g), Math.round(b)];
}

export interface AtlasSpot {
  x: number;
  y: number;
  title: string;
  subtitle: string;
  lead: WorldProfile;
  weights: Array<{ id: string; w: number }>;
  tonic: number;
  dna: HarmonicDNA;
  mix: Record<VoiceKey, number>;
  space: RoomSpace;
  palette: WorldPalette;
  flora: WorldProfile['flora'];
  breathSec: number;
}

/**
 * Continuous Inverse-Distance-Weighted interpolation on the 1000x700 Topographic Harmonic Atlas.
 * Interpolates HarmonicDNA rules, acoustic mix, room acoustics, and nocturnal palette cleanly.
 */
export function blendAtlasAt(rawX: number, rawY: number): AtlasSpot {
  const x = clamp(rawX, 30, ATLAS_WIDTH - 30);
  const y = clamp(rawY, 30, ATLAS_HEIGHT - 30);

  // Check exact snap within 20px of a world center
  for (const w of WORLDS) {
    if (Math.hypot(w.x - x, w.y - y) < 20) {
      return {
        x: w.x,
        y: w.y,
        title: w.name,
        subtitle: w.subtitle,
        lead: w,
        weights: [{ id: w.id, w: 1 }],
        tonic: w.tonic,
        dna: { ...w.dna },
        mix: { ...w.mix },
        space: { ...w.space },
        palette: w.palette,
        flora: w.flora,
        breathSec: w.breathSec,
      };
    }
  }

  // Smooth Gaussian / IDW blend of top 3 nearest worlds
  const ranked = WORLDS.map((world) => {
    const d = Math.max(1, Math.hypot(world.x - x, world.y - y));
    return { world, score: 1 / Math.pow(d, 2.35) };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const sum = ranked.reduce((s, r) => s + r.score, 0);
  const norm = ranked.map((r) => ({ world: r.world, w: r.score / sum }));
  const lead = norm[0].world;
  const second = norm[1];

  const lin = (fn: (w: WorldProfile) => number) => norm.reduce((s, r) => s + fn(r.world) * r.w, 0);

  const dna: HarmonicDNA = {
    mode: lead.dna.mode,
    form: lead.dna.form,
    gravity: lin((w) => w.dna.gravity),
    leadingTone: lin((w) => w.dna.leadingTone),
    chromaticism: lin((w) => w.dna.chromaticism),
    pedalBias: lin((w) => w.dna.pedalBias),
    suspensionRate: lin((w) => w.dna.suspensionRate),
    extensionRichness: lin((w) => w.dna.extensionRichness),
    baseSec: lin((w) => w.dna.baseSec),
    tintinnabuli: lin((w) => w.dna.tintinnabuli),
    hemiola: lin((w) => w.dna.hemiola),
  };

  const mix = {} as Record<VoiceKey, number>;
  for (const k of VOICE_KEYS) {
    mix[k] = Number(clamp(lin((w) => w.mix[k]), 0, 1).toFixed(3));
  }

  const space: RoomSpace = {
    preset: lead.space.preset,
    decay: lin((w) => w.space.decay),
    erMix: lin((w) => w.space.erMix),
    wet: lin((w) => w.space.wet),
    shimmer: lin((w) => w.space.shimmer),
    dampHz: lin((w) => w.space.dampHz),
    echoMix: lin((w) => w.space.echoMix),
    tapeWarmth: lin((w) => w.space.tapeWarmth),
    tapeWow: lin((w) => w.space.tapeWow),
  };

  const palette: WorldPalette = {
    skyTop: mixRgb(norm.map((r) => ({ c: r.world.palette.skyTop, w: r.w }))),
    skyBot: mixRgb(norm.map((r) => ({ c: r.world.palette.skyBot, w: r.w }))),
    glow: mixRgb(norm.map((r) => ({ c: r.world.palette.glow, w: r.w }))),
    hills: [0, 1, 2, 3].map((k) => mixRgb(norm.map((r) => ({ c: r.world.palette.hills[k], w: r.w })))) as [Rgb, Rgb, Rgb, Rgb],
    accentHex: lead.palette.accentHex,
  };

  const title = second && second.w > 0.24 ? `Between ${lead.short} & ${second.world.short}` : `Near ${lead.name}`;
  const subtitle = second && second.w > 0.24 ? `${lead.name} drifting toward ${second.world.name}` : lead.subtitle;

  return {
    x,
    y,
    title,
    subtitle,
    lead,
    weights: norm.map((r) => ({ id: r.world.id, w: r.w })),
    tonic: lead.tonic,
    dna,
    mix,
    space,
    palette,
    flora: [...new Set([...lead.flora.slice(0, 3), ...(second?.world.flora.slice(0, 2) ?? [])])],
    breathSec: lin((w) => w.breathSec),
  };
}

/**
 * Generates a graceful multi-stop Evening Journey within `wanderRadius` (0..1) of Home.
 * When wanderRadius < 0.08, stays at Home as a single focused piece.
 */
export function planAtlasWaypoints(
  homeX: number,
  homeY: number,
  wanderRadius: number,
  seed: number,
): Array<{ x: number; y: number }> {
  const start = { x: clamp(homeX, 40, ATLAS_WIDTH - 40), y: clamp(homeY, 40, ATLAS_HEIGHT - 40) };
  if (wanderRadius < 0.08) return [start];

  const rnd = mulberry32(seed ^ 0x517cc1b7);
  const maxDist = lerp(180, 680, clamp(wanderRadius));
  const candidates = WORLDS.filter((w) => {
    const d = Math.hypot(w.x - start.x, w.y - start.y);
    return d > 95 && d <= maxDist;
  });

  // Sort by gentle angular sweep so the journey forms a graceful curve, never zig-zagging
  const picked: Array<{ x: number; y: number }> = [];
  const pool = [...candidates].sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y));

  const targetExtra = wanderRadius > 0.65 ? 3 : 2;
  for (let i = 0; i < targetExtra && pool.length > 0; i++) {
    const idx = Math.floor(rnd() * Math.min(pool.length, 3));
    const w = pool.splice(idx, 1)[0];
    // Slightly wander between worlds on middle stops for organic exploration
    const drift = i === 1 && rnd() < 0.5 ? 0.25 : 0;
    picked.push({
      x: Math.round(lerp(w.x, start.x, drift)),
      y: Math.round(lerp(w.y, start.y, drift)),
    });
  }

  if (!picked.length) {
    // Fallback gentle stroll point within radius
    const ang = rnd() * Math.PI * 2;
    picked.push({
      x: Math.round(clamp(start.x + Math.cos(ang) * maxDist * 0.6, 80, ATLAS_WIDTH - 80)),
      y: Math.round(clamp(start.y + Math.sin(ang) * maxDist * 0.6, 80, ATLAS_HEIGHT - 80)),
    });
  }

  return [start, ...picked];
}
