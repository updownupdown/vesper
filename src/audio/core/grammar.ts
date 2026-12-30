/**
 * Modal-Functional & Neo-Riemannian Harmonic Grammar.
 *
 * Generates coherent, human-sounding phrase progressions tied directly to the 3D
 * emotional arc: clean modal chords, beam-searched functional motion, explicit cadences,
 * mid-chord 4-3 / 9-8 suspensions, Lower-Interval-Limit voicings, open-10th LH spreads,
 * harmonic-rhythm acceleration, and 2-chord Pivot Modulation bridges.
 */
import {
  circleOfFifthsDistance,
  clamp,
  keyLabel,
  lerp,
  mod,
  MODE_SPECS,
  noteName,
  type ComposedChord,
  type FormSection,
  type GrammarChord,
  type HarmonicDNA,
  type HarmonicFunction,
  type ModeKey,
  type SuspensionSpec,
} from './model';

const FUNC_MATRIX: Record<HarmonicFunction, Record<HarmonicFunction, number>> = {
  T: { T: -1.4, T_EXT: 1.0, PD: 1.35, D_MODAL: 0.85, D_STRONG: 0.5, MEDIANT: 0.72, PEDAL: 0.9 },
  T_EXT: { T: 0.4, T_EXT: -1.2, PD: 1.3, D_MODAL: 0.95, D_STRONG: 0.7, MEDIANT: 0.8, PEDAL: 0.5 },
  PD: { T: 0.95, T_EXT: 0.2, PD: -0.9, D_MODAL: 1.4, D_STRONG: 1.35, MEDIANT: 0.9, PEDAL: 0.4 },
  D_MODAL: { T: 1.5, T_EXT: 0.6, PD: 0.55, D_MODAL: -1.4, D_STRONG: 0.4, MEDIANT: 0.95, PEDAL: 0.6 },
  D_STRONG: { T: 1.85, T_EXT: -0.6, PD: -1.1, D_MODAL: -0.8, D_STRONG: -1.8, MEDIANT: 1.2, PEDAL: 0.2 },
  MEDIANT: { T: 1.2, T_EXT: 0.7, PD: 1.1, D_MODAL: 1.0, D_STRONG: 0.9, MEDIANT: -1.5, PEDAL: 0.6 },
  PEDAL: { T: 1.1, T_EXT: 0.8, PD: 1.0, D_MODAL: 0.9, D_STRONG: 0.5, MEDIANT: 0.7, PEDAL: -0.4 },
};

interface RawSpec {
  d: number;
  q: GrammarChord['quality'];
  ext: number[];
  fn: HarmonicFunction;
  ten: number;
  br: number;
  roman: string;
  label: string;
}

const MODE_PALETTE_SPECS: Record<ModeKey, RawSpec[]> = {
  aeolian: [
    { d: 0, q: 'm', ext: [2], fn: 'T', ten: 0.08, br: -0.2, roman: 'i(add9)', label: 'Tonic · Home' },
    { d: 0, q: 'sus2', ext: [], fn: 'PEDAL', ten: 0.18, br: 0.0, roman: 'isus2', label: 'Open Tonic Hover' },
    { d: 0, q: 'm', ext: [10, 2], fn: 'T_EXT', ten: 0.22, br: -0.1, roman: 'i9', label: 'Nocturnal Tonic 9th' },
    { d: 2, q: 'M', ext: [11], fn: 'T_EXT', ten: 0.28, br: 0.65, roman: '♭IIImaj7', label: 'Relative Major Lift' },
    { d: 2, q: 'M', ext: [2], fn: 'T_EXT', ten: 0.24, br: 0.55, roman: '♭III(add9)', label: 'Open Relative Glow' },
    { d: 3, q: 'm', ext: [2], fn: 'PD', ten: 0.48, br: -0.45, roman: 'iv(add9)', label: 'Predominant Sigh' },
    { d: 3, q: 'm', ext: [10], fn: 'PD', ten: 0.52, br: -0.35, roman: 'iv7', label: 'Deep Subdominant 7th' },
    { d: 5, q: 'M', ext: [11], fn: 'PD', ten: 0.54, br: 0.35, roman: '♭VImaj7', label: 'Warm Submediant' },
    { d: 5, q: 'M', ext: [2], fn: 'PD', ten: 0.42, br: 0.28, roman: '♭VI(add9)', label: 'Luminous Submediant' },
    { d: 6, q: 'M', ext: [2], fn: 'D_MODAL', ten: 0.62, br: 0.4, roman: '♭VII(add9)', label: 'Modal Subtonic Pull' },
    { d: 6, q: 'sus2', ext: [], fn: 'D_MODAL', ten: 0.54, br: 0.22, roman: '♭VIIsus2', label: 'Suspended Subtonic' },
    { d: 4, q: 'm', ext: [10], fn: 'D_MODAL', ten: 0.58, br: -0.3, roman: 'v7', label: 'Soft Minor Dominant' },
    { d: 1, q: 'hdim', ext: [], fn: 'PD', ten: 0.78, br: -0.7, roman: 'iiø7', label: 'Shadow Half-Dim' },
  ],
  dorian: [
    { d: 0, q: 'm', ext: [2], fn: 'T', ten: 0.08, br: -0.1, roman: 'i(add9)', label: 'Dorian Home' },
    { d: 0, q: 'sus2', ext: [], fn: 'PEDAL', ten: 0.18, br: 0.1, roman: 'isus2', label: 'Suspended Open Home' },
    { d: 0, q: 'm', ext: [10], fn: 'T_EXT', ten: 0.20, br: -0.05, roman: 'i7', label: 'Warm Dorian 7th' },
    { d: 2, q: 'M', ext: [11], fn: 'T_EXT', ten: 0.26, br: 0.65, roman: '♭IIImaj7', label: 'Luminous Relative' },
    { d: 2, q: 'M', ext: [2], fn: 'T_EXT', ten: 0.24, br: 0.55, roman: '♭III(add9)', label: 'Pastoral Mediant' },
    { d: 3, q: 'M', ext: [2], fn: 'PD', ten: 0.46, br: 0.55, roman: 'IV(add9)', label: 'Dorian Sunlit IV' },
    { d: 3, q: 'sus2', ext: [], fn: 'PD', ten: 0.40, br: 0.42, roman: 'IVsus2', label: 'Open Dorian IV' },
    { d: 1, q: 'm', ext: [10], fn: 'PD', ten: 0.52, br: -0.15, roman: 'ii7', label: 'Tender Supertonic' },
    { d: 1, q: 'm', ext: [2], fn: 'PD', ten: 0.44, br: -0.1, roman: 'ii(add9)', label: 'Soft Supertonic' },
    { d: 6, q: 'M', ext: [2], fn: 'D_MODAL', ten: 0.60, br: 0.35, roman: '♭VII(add9)', label: 'Modal Subtonic' },
    { d: 4, q: 'm', ext: [10], fn: 'D_MODAL', ten: 0.56, br: -0.2, roman: 'v7', label: 'Gentle Dominant' },
    { d: 4, q: 'm', ext: [2], fn: 'D_MODAL', ten: 0.50, br: -0.18, roman: 'v(add9)', label: 'Veiled Minor V' },
  ],
  mixolydian: [
    { d: 0, q: 'M', ext: [2], fn: 'T', ten: 0.08, br: 0.45, roman: 'I(add9)', label: 'Cathedral Tonic' },
    { d: 0, q: 'sus2', ext: [], fn: 'PEDAL', ten: 0.18, br: 0.25, roman: 'Isus2', label: 'Open Fifth Drone' },
    { d: 5, q: 'm', ext: [10], fn: 'T_EXT', ten: 0.30, br: -0.15, roman: 'vi7', label: 'Reflective Relative' },
    { d: 5, q: 'm', ext: [2], fn: 'T_EXT', ten: 0.26, br: -0.1, roman: 'vi(add9)', label: 'Nocturnal Submediant' },
    { d: 3, q: 'M', ext: [11], fn: 'PD', ten: 0.44, br: 0.55, roman: 'IVmaj7', label: 'Plagal Openness' },
    { d: 3, q: 'M', ext: [2], fn: 'PD', ten: 0.38, br: 0.48, roman: 'IV(add9)', label: 'Warm Subdominant' },
    { d: 1, q: 'm', ext: [10], fn: 'PD', ten: 0.52, br: -0.1, roman: 'ii7', label: 'Warm Predominant' },
    { d: 6, q: 'M', ext: [2], fn: 'D_MODAL', ten: 0.60, br: 0.28, roman: '♭VII(add9)', label: 'Mixolydian Pull' },
    { d: 6, q: 'M', ext: [11], fn: 'D_MODAL', ten: 0.56, br: 0.32, roman: '♭VIImaj7', label: 'Broad Subtonic' },
    { d: 4, q: 'm', ext: [10], fn: 'D_MODAL', ten: 0.58, br: -0.2, roman: 'v7', label: 'Modal Dominant' },
  ],
  lydian: [
    { d: 0, q: 'M', ext: [11, 2], fn: 'T', ten: 0.08, br: 0.72, roman: 'Imaj9', label: 'Weightless Lydian Home' },
    { d: 0, q: 'sus2', ext: [], fn: 'PEDAL', ten: 0.18, br: 0.45, roman: 'Isus2', label: 'Floating Horizon' },
    { d: 0, q: 'M', ext: [2], fn: 'T_EXT', ten: 0.15, br: 0.62, roman: 'I(add9)', label: 'Luminous Tonic' },
    { d: 5, q: 'm', ext: [10], fn: 'T_EXT', ten: 0.26, br: 0.1, roman: 'vi7', label: 'Quiet Shadow' },
    { d: 5, q: 'm', ext: [2], fn: 'T_EXT', ten: 0.24, br: 0.05, roman: 'vi(add9)', label: 'Wistful Shade' },
    { d: 1, q: 'M', ext: [2], fn: 'PD', ten: 0.52, br: 0.85, roman: 'II(add9)', label: 'Lydian Bright II' },
    { d: 1, q: 'sus2', ext: [], fn: 'PD', ten: 0.44, br: 0.72, roman: 'IIsus2', label: 'Suspended Lydian II' },
    { d: 2, q: 'm', ext: [10], fn: 'T_EXT', ten: 0.36, br: 0.2, roman: 'iii7', label: 'Dreamy Mediant' },
    { d: 4, q: 'M', ext: [2], fn: 'D_MODAL', ten: 0.58, br: 0.62, roman: 'V(add9)', label: 'Luminous Dominant' },
    { d: 4, q: 'sus2', ext: [], fn: 'D_MODAL', ten: 0.48, br: 0.52, roman: 'Vsus2', label: 'Airy Dominant' },
    { d: 6, q: 'm', ext: [10], fn: 'D_MODAL', ten: 0.64, br: 0.3, roman: 'vii7', label: 'Gossamer Leading' },
  ],
  ionian: [
    { d: 0, q: 'M', ext: [2], fn: 'T', ten: 0.08, br: 0.5, roman: 'I(add9)', label: 'Warm Tonic Glow' },
    { d: 0, q: 'M', ext: [11], fn: 'T_EXT', ten: 0.18, br: 0.6, roman: 'Imaj7', label: 'Nostalgic Maj7' },
    { d: 0, q: 'sus2', ext: [], fn: 'PEDAL', ten: 0.16, br: 0.4, roman: 'Isus2', label: 'Open Pastoral Home' },
    { d: 5, q: 'm', ext: [10, 2], fn: 'T_EXT', ten: 0.30, br: -0.15, roman: 'vi9', label: 'Wistful Relative' },
    { d: 5, q: 'm', ext: [2], fn: 'T_EXT', ten: 0.24, br: -0.1, roman: 'vi(add9)', label: 'Tender Relative Minor' },
    { d: 3, q: 'M', ext: [11], fn: 'PD', ten: 0.44, br: 0.58, roman: 'IVmaj7', label: 'Plagal Breath' },
    { d: 3, q: 'M', ext: [2], fn: 'PD', ten: 0.38, br: 0.52, roman: 'IV(add9)', label: 'Sunlit Subdominant' },
    { d: 1, q: 'm', ext: [10], fn: 'PD', ten: 0.50, br: -0.05, roman: 'ii7', label: 'Predominant Lean' },
    { d: 1, q: 'm', ext: [2], fn: 'PD', ten: 0.46, br: 0.0, roman: 'ii(add9)', label: 'Soft Supertonic' },
    { d: 2, q: 'm', ext: [10], fn: 'T_EXT', ten: 0.38, br: 0.1, roman: 'iii7', label: 'Soft Mediant' },
    { d: 4, q: 'M', ext: [2], fn: 'D_MODAL', ten: 0.62, br: 0.42, roman: 'V(add9)', label: 'Open Dominant' },
    { d: 4, q: 'sus2', ext: [], fn: 'D_MODAL', ten: 0.52, br: 0.36, roman: 'Vsus2', label: 'Floating Dominant' },
  ],
  phrygian: [
    { d: 0, q: 'm', ext: [2], fn: 'T', ten: 0.10, br: -0.45, roman: 'i', label: 'Cavern Tonic' },
    { d: 0, q: 'sus2', ext: [], fn: 'PEDAL', ten: 0.22, br: -0.3, roman: 'i5', label: 'Hollow Vault Drone' },
    { d: 0, q: 'm', ext: [10], fn: 'T_EXT', ten: 0.24, br: -0.4, roman: 'i7', label: 'Resonant Cavern 7th' },
    { d: 1, q: 'M', ext: [11], fn: 'PD', ten: 0.66, br: -0.55, roman: '♭IImaj7', label: 'Phrygian Shadow ♭II' },
    { d: 1, q: 'M', ext: [2], fn: 'PD', ten: 0.58, br: -0.48, roman: '♭II(add9)', label: 'Veiled Phrygian ♭II' },
    { d: 2, q: 'M', ext: [2], fn: 'T_EXT', ten: 0.36, br: 0.15, roman: '♭III(add9)', label: 'Distant Torch' },
    { d: 3, q: 'm', ext: [10], fn: 'PD', ten: 0.50, br: -0.5, roman: 'iv7', label: 'Deep Subdominant' },
    { d: 3, q: 'm', ext: [2], fn: 'PD', ten: 0.44, br: -0.42, roman: 'iv(add9)', label: 'Dark Plagal Sigh' },
    { d: 5, q: 'M', ext: [11], fn: 'PD', ten: 0.56, br: -0.1, roman: '♭VImaj7', label: 'Vaulted Submediant' },
    { d: 6, q: 'm', ext: [10], fn: 'D_MODAL', ten: 0.64, br: -0.4, roman: '♭vii7', label: 'Subtonic Pull' },
  ],
};

export function buildPalette(tonic: number, modeKey: ModeKey, dna: HarmonicDNA): GrammarChord[] {
  const s = MODE_SPECS[modeKey].scale;
  const deg = (i: number) => s[mod(i, 7)];
  const list: GrammarChord[] = [];

  for (const sp of MODE_PALETTE_SPECS[modeKey]) {
    const root = deg(sp.d);
    const tri = sp.q === 'm' ? [0, 3, 7] : sp.q === 'M' ? [0, 4, 7] : sp.q === 'sus2' ? [0, 2, 7] : [0, 3, 6, 10];
    const ext = dna.extensionRichness > 0.42 ? sp.ext : [];
    const relNotes = [...new Set([...tri, ...ext].map((n) => mod(root + n)))];
    list.push({
      tonic,
      modeKey,
      root,
      bass: root,
      relNotes,
      pcs: relNotes.map((n) => mod(tonic + n)),
      bassPc: mod(tonic + root),
      quality: sp.q,
      ext,
      fn: sp.fn,
      tension: sp.ten,
      brightness: sp.br,
      roman: sp.roman,
      label: sp.label,
    });
  }

  // First-inversion tonic & subdominant for stepwise lament basslines!
  const isMin = MODE_SPECS[modeKey].minor;
  const thirdRel = isMin ? 3 : 4;
  list.push({
    tonic,
    modeKey,
    root: 0,
    bass: thirdRel,
    relNotes: [0, thirdRel, 7],
    pcs: [0, thirdRel, 7].map((n) => mod(tonic + n)),
    bassPc: mod(tonic + thirdRel),
    quality: isMin ? 'm' : 'M',
    ext: [],
    fn: 'T_EXT',
    tension: 0.34,
    brightness: 0.1,
    roman: isMin ? 'i/♭3' : 'I/3',
    label: 'First-Inversion Passing',
    inversion: true,
  });

  // First-inversion IV / iv for silky descending bass voice-leading
  const ivIsMin = modeKey === 'aeolian' || modeKey === 'phrygian';
  const ivThird = mod(5 + (ivIsMin ? 3 : 4));
  if (modeKey !== 'lydian') {
    list.push({
      tonic,
      modeKey,
      root: 5,
      bass: ivThird,
      relNotes: [5, ivThird, 0],
      pcs: [5, ivThird, 0].map((n) => mod(tonic + n)),
      bassPc: mod(tonic + ivThird),
      quality: ivIsMin ? 'm' : 'M',
      ext: [],
      fn: 'PD',
      tension: 0.46,
      brightness: ivIsMin ? -0.25 : 0.35,
      roman: ivIsMin ? 'iv/♭6' : 'IV/6',
      label: 'First-Inversion Plagal',
      inversion: true,
    });
  }

  // Raised leading-tone V reserved for major peaks
  if (dna.leadingTone > 0.15 && isMin) {
    list.push({
      tonic,
      modeKey,
      root: 7,
      bass: 7,
      relNotes: [7, 11, 2],
      pcs: [7, 11, 2].map((n) => mod(tonic + n)),
      bassPc: mod(tonic + 7),
      quality: 'M',
      ext: [],
      fn: 'D_STRONG',
      tension: 0.86,
      brightness: 0.25,
      roman: 'V',
      label: 'Leading-Tone Dominant',
    });
  }

  // Neo-Riemannian Chromatic Mediants (L / P / LP) for emotional peaks!
  if (dna.chromaticism > 0.18) {
    if (modeKey === 'dorian' || !isMin) {
      // Borrowed ♭VImaj7 & minor iv / ♭vi (classic AWVFTS / Richter tear-jerker!)
      list.push({
        tonic,
        modeKey,
        root: 8,
        bass: 8,
        relNotes: [8, 0, 3, 7],
        pcs: [8, 0, 3, 7].map((n) => mod(tonic + n)),
        bassPc: mod(tonic + 8),
        quality: 'M',
        ext: [11],
        fn: 'MEDIANT',
        tension: 0.78,
        brightness: -0.32,
        roman: '♭VImaj7',
        label: 'Chromatic Mediant (L)',
        isMediant: true,
      });
      list.push({
        tonic,
        modeKey,
        root: isMin ? 8 : 5,
        bass: isMin ? 8 : 5,
        relNotes: isMin ? [8, 11, 3] : [5, 8, 0],
        pcs: (isMin ? [8, 11, 3] : [5, 8, 0]).map((n) => mod(tonic + n)),
        bassPc: mod(tonic + (isMin ? 8 : 5)),
        quality: 'm',
        ext: [],
        fn: 'MEDIANT',
        tension: 0.88,
        brightness: -0.68,
        roman: isMin ? '♭vi' : 'iv',
        label: isMin ? 'Neo-Riemannian LP Shadow' : 'Borrowed Minor iv',
        isMediant: true,
      });
    } else {
      list.push({
        tonic,
        modeKey,
        root: 8,
        bass: 8,
        relNotes: [8, 11, 3],
        pcs: [8, 11, 3].map((n) => mod(tonic + n)),
        bassPc: mod(tonic + 8),
        quality: 'm',
        ext: [],
        fn: 'MEDIANT',
        tension: 0.88,
        brightness: -0.68,
        roman: '♭vi',
        label: 'Neo-Riemannian LP Shadow',
        isMediant: true,
      });
      list.push({
        tonic,
        modeKey,
        root: 1,
        bass: 1,
        relNotes: [1, 5, 8, 0],
        pcs: [1, 5, 8, 0].map((n) => mod(tonic + n)),
        bassPc: mod(tonic + 1),
        quality: 'M',
        ext: [11],
        fn: 'MEDIANT',
        tension: 0.84,
        brightness: -0.45,
        roman: '♭IImaj7',
        label: 'Neapolitan Veil',
        isMediant: true,
      });
    }
  }

  // Applied Secondary Dominants (strictly resolved via `resolvesToRoots`!)
  if (dna.leadingTone > 0.34 || dna.chromaticism > 0.45) {
    if (isMin && modeKey !== 'phrygian') {
      list.push({
        tonic,
        modeKey,
        root: 0,
        bass: 0,
        relNotes: [0, 4, 7, 10],
        pcs: [0, 4, 7, 10].map((n) => mod(tonic + n)),
        bassPc: mod(tonic),
        quality: 'M',
        ext: [10],
        fn: 'MEDIANT',
        tension: 0.72,
        brightness: 0.35,
        roman: 'V7/iv',
        label: 'Applied Dominant (V7/iv)',
        isMediant: true,
        resolvesToRoots: [5],
      });
    }
    if (dna.chromaticism > 0.48 && (modeKey === 'aeolian' || modeKey === 'dorian')) {
      list.push({
        tonic,
        modeKey,
        root: 3,
        bass: 3,
        relNotes: [3, 7, 10, 1],
        pcs: [3, 7, 10, 1].map((n) => mod(tonic + n)),
        bassPc: mod(tonic + 3),
        quality: 'M',
        ext: [10],
        fn: 'MEDIANT',
        tension: 0.78,
        brightness: 0.18,
        roman: 'V7/♭VI',
        label: 'Applied Dominant (V7/♭VI)',
        isMediant: true,
        resolvesToRoots: [8],
      });
    }
  }

  return list;
}

export function formatChordSymbol(c: GrammarChord): string {
  const rName = noteName(mod(c.tonic + c.root), c.tonic, c.modeKey);
  const bName = noteName(c.bassPc, c.tonic, c.modeKey);
  let q = '';
  if (c.quality === 'hdim') q = 'ø7';
  else if (c.quality === 'sus2') q = 'sus2';
  else if (c.quality === 'm') {
    if (c.ext.includes(10) && c.ext.includes(2)) q = 'm9';
    else if (c.ext.includes(10)) q = 'm7';
    else if (c.ext.includes(2)) q = 'm(add9)';
    else q = 'm';
  } else {
    if (c.ext.includes(11) && c.ext.includes(2)) q = 'maj9';
    else if (c.ext.includes(11)) q = 'maj7';
    else if (c.ext.includes(10) && c.ext.includes(2)) q = '9';
    else if (c.ext.includes(10)) q = '7';
    else if (c.ext.includes(2)) q = '(add9)';
  }
  const slash = c.bass !== c.root ? `/${bName}` : '';
  return `${rName}${q}${slash}`;
}

export function chordIdentityKey(c: GrammarChord): string {
  return `${c.tonic}:${c.modeKey}:${c.root}:${c.bass}:${c.quality}:${c.ext.join(',')}`;
}

export interface NoveltyMemory {
  seen4: Set<string>;
  seen3: Set<string>;
  tail: string[];
}

export function createNoveltyMemory(): NoveltyMemory {
  return { seen4: new Set(), seen3: new Set(), tail: [] };
}

export function recordNoveltyChord(mem: NoveltyMemory, c: GrammarChord): void {
  const k = chordIdentityKey(c);
  mem.tail.push(k);
  if (mem.tail.length > 6) mem.tail.shift();
  const n = mem.tail.length;
  if (n >= 3) mem.seen3.add(`${mem.tail[n - 3]}|${mem.tail[n - 2]}|${mem.tail[n - 1]}`);
  if (n >= 4) mem.seen4.add(`${mem.tail[n - 4]}|${mem.tail[n - 3]}|${mem.tail[n - 2]}|${mem.tail[n - 1]}`);
}

export function voiceLeadingDist(a: GrammarChord, b: GrammarChord): number {
  let sum = 0;
  for (const p of b.pcs) {
    let best = 6;
    for (const q of a.pcs) {
      const d = Math.min(mod(p - q), mod(q - p));
      if (d < best) best = d;
    }
    sum += best;
  }
  return sum / Math.max(1, b.pcs.length);
}

export function sharedToneCount(a: GrammarChord, b: GrammarChord): number {
  return b.pcs.filter((p) => a.pcs.includes(p)).length;
}

/** Beam-search phrase composer jointly optimizing functional syntax, smooth tension curve, voice-leading, common-tone stasis, strict applied dominants, 4-gram novelty, and cadences. */
export function composePhraseChords(
  palette: GrammarChord[],
  sec: FormSection,
  prevChord: GrammarChord | null,
  dna: HarmonicDNA,
  gravityScale: number,
  rnd: () => number,
  thematicAnchor: GrammarChord | null = null,
  novelty?: NoveltyMemory,
): GrammarChord[] {
  const N = sec.chords;
  const BEAM = 20;
  const isAmbientDrift = gravityScale < 0.72 || dna.pedalBias > 0.7;

  const targets = Array.from({ length: N }, (_, k) => {
    const u = N > 1 ? k / (N - 1) : 0.5;
    // Smooth cosine easing inside each section eliminates harsh linear slopes
    const smoothU = 0.5 - 0.5 * Math.cos(u * Math.PI);
    const raw = lerp(sec.t0, sec.t1, smoothU);
    if (k === N - 1 && (sec.cadence === 'plagal' || sec.cadence === 'authentic')) {
      return Math.min(raw, lerp(0.24, 0.14, clamp(gravityScale / 1.3)));
    }
    if (k === N - 2 && (sec.cadence === 'authentic' || sec.cadence === 'deceptive')) {
      return Math.max(raw, lerp(0.56, 0.76, clamp(gravityScale / 1.3)));
    }
    return clamp(raw * (0.72 + 0.36 * gravityScale), 0.05, 0.94);
  });

  const histTail = novelty ? novelty.tail : [];

  let beams: Array<{ seq: GrammarChord[]; keys: string[]; score: number }> = [{ seq: [], keys: [], score: 0 }];
  for (let k = 0; k < N; k++) {
    const nextBeams: Array<{ seq: GrammarChord[]; keys: string[]; score: number }> = [];
    for (const b of beams) {
      const last = b.seq.length ? b.seq[b.seq.length - 1] : prevChord;
      const prev2 = b.seq.length >= 2 ? b.seq[b.seq.length - 2] : null;
      for (const cand of palette) {
        if (last && cand.root === last.root && cand.bass === last.bass && cand.quality === last.quality && N > 2) continue;
        // Never end a phrase stranded on an unresolved applied secondary dominant
        if (k === N - 1 && cand.resolvesToRoots) continue;

        let sc = 0;

        // Strict Applied Secondary Dominant Resolution (V7/iv -> iv, V7/♭VI -> ♭VI)
        if (last?.resolvesToRoots) {
          if (last.resolvesToRoots.includes(cand.root) && !cand.resolvesToRoots) {
            sc += 3.6;
          } else {
            sc -= 9.5;
          }
        }

        // Thematic harmonic memory: A' and A'' echo the opening harmony of A for unmistakable human structure
        if (k === 0 && thematicAnchor && (sec.motifOp === 'sequence' || sec.motifOp === 'callback')) {
          if (cand.root === thematicAnchor.root && cand.quality === thematicAnchor.quality) sc += 1.25;
        }

        if (last && last.tonic === cand.tonic) {
          sc += (FUNC_MATRIX[last.fn]?.[cand.fn] ?? 0) * (0.52 + 0.76 * dna.gravity * gravityScale);
        } else if (k === 0 && (sec.motifOp === 'hint' || sec.motifOp === 'state')) {
          sc += cand.fn === 'T' ? 2.6 : cand.fn === 'PEDAL' ? 2.1 : -0.6;
        }

        // Smooth tension tracking + penalty for sudden chord-to-chord tension cliffs
        sc -= 2.75 * Math.abs(cand.tension - targets[k]);
        if (last && Math.abs(cand.tension - last.tension) > 0.42 && k < N - 1) {
          sc -= 1.1;
        }

        if (last) {
          const vl = voiceLeadingDist(last, cand);
          const shared = sharedToneCount(last, cand);
          sc -= vl * (isAmbientDrift ? 0.72 : 0.52);
          // Reward lush common-tone retention (especially in Low Orbit / Stillwater / low Gravity!)
          if (shared >= 2) sc += isAmbientDrift ? 1.35 : 0.85;
          else if (shared === 1) sc += 0.55;
          else sc -= isAmbientDrift ? 1.1 : 0.35;

          const bStep = Math.min(mod(cand.bassPc - last.bassPc), mod(last.bassPc - cand.bassPc));
          if (bStep === 0 && isAmbientDrift) sc += 0.55;
          else if (bStep >= 1 && bStep <= 2) sc += 0.62;
          else if (bStep === 5 || bStep === 7) sc += 0.38;
        }

        // Prevent ping-ponging A -> B -> A inside a single 4-chord phrase
        if (prev2 && prev2.root === cand.root && prev2.quality === cand.quality) sc -= 1.65;

        // 4-Gram & 3-Gram Harmonic Novelty Memory (prevents repeating stretches over 20+ minutes!)
        const ck = chordIdentityKey(cand);
        if (novelty) {
          const combined = [...histTail, ...b.keys, ck];
          const cl = combined.length;
          if (cl >= 4) {
            const g4 = `${combined[cl - 4]}|${combined[cl - 3]}|${combined[cl - 2]}|${combined[cl - 1]}`;
            if (novelty.seen4.has(g4)) sc -= 5.2;
          }
          if (cl >= 3) {
            const g3 = `${combined[cl - 3]}|${combined[cl - 2]}|${combined[cl - 1]}`;
            if (novelty.seen3.has(g3)) sc -= 1.85;
          }
        }

        // Low-gravity weightless mode favors open pedals/mediants over hard dominant tension
        if (gravityScale < 0.65) {
          if (cand.fn === 'D_STRONG') sc -= 1.6;
          if (cand.fn === 'PEDAL' || cand.fn === 'T_EXT') sc += 0.65;
        }

        // Explicit Cadential Grammar on final 2 chords
        if (k === N - 1) {
          if (sec.cadence === 'half') sc += cand.fn === 'D_MODAL' || cand.fn === 'D_STRONG' || (cand.fn === 'PD' && cand.root === 5) ? 3.2 : -1.2;
          else if (sec.cadence === 'deceptive') sc += cand.root === 8 && cand.quality === 'M' ? 4.2 : cand.isMediant ? 2.0 : -1.4;
          else if (sec.cadence === 'plagal') sc += cand.fn === 'T' ? 3.8 : -2.0;
          else if (sec.cadence === 'authentic') sc += cand.fn === 'T' ? 4.0 : -2.2;
          else if (sec.cadence === 'open') sc += cand.fn === 'T' || cand.fn === 'PEDAL' || cand.fn === 'T_EXT' ? 2.2 : 0;
        }
        if (k === N - 2) {
          if (sec.cadence === 'plagal') sc += cand.fn === 'PD' && (cand.root === 5 || cand.root === 8 || cand.root === 2) ? 2.8 : 0;
          else if (sec.cadence === 'authentic') sc += cand.fn === 'D_STRONG' || cand.fn === 'D_MODAL' ? 2.9 : 0;
          else if (sec.cadence === 'deceptive') sc += cand.fn === 'D_STRONG' || cand.fn === 'D_MODAL' ? 2.6 : 0;
        }

        sc += (rnd() - 0.5) * 0.78;
        nextBeams.push({ seq: [...b.seq, cand], keys: [...b.keys, ck], score: b.score + sc });
      }
    }
    nextBeams.sort((a, b) => b.score - a.score);
    beams = nextBeams.slice(0, BEAM);
  }
  return beams[0].seq;
}

/** Build a genuine 2-chord Pivot / Common-Tone Modulation Bridge from old key -> new key. */
export function buildPivotBridge(
  oldTonic: number,
  oldMode: ModeKey,
  newTonic: number,
  newMode: ModeKey,
  dna: HarmonicDNA,
): GrammarChord[] {
  const palOld = buildPalette(oldTonic, oldMode, dna);
  const palNew = buildPalette(newTonic, newMode, dna);
  const newScale = new Set(MODE_SPECS[newMode].scale.map((n) => mod(newTonic + n)));

  // Chord 1: Pivot chord maximizing overlap with the destination scale
  let bestPivot = palOld[0];
  let bestScore = -1;
  for (const c of palOld) {
    if (c.fn === 'T') continue;
    const overlap = c.pcs.filter((p) => newScale.has(p)).length / c.pcs.length;
    if (overlap > bestScore) {
      bestScore = overlap;
      bestPivot = c;
    }
  }

  // Chord 2: Dominant / Subtonic setup in the destination key
  const setup = palNew.find((c) => c.fn === 'D_MODAL') ?? palNew.find((c) => c.fn === 'PD') ?? palNew[0];
  return [
    { ...bestPivot, isPivot: true, pivotToTonic: newTonic, pivotToMode: newMode },
    { ...setup, isPivot: true, pivotToTonic: newTonic, pivotToMode: newMode },
  ];
}

/** Detect and attach a real prepared 4-3 or 9-8 suspension that resolves mid-chord. */
export function detectSuspension(
  prev: GrammarChord | null,
  cur: GrammarChord,
  dna: HarmonicDNA,
  rnd: () => number,
): SuspensionSpec | null {
  if (!prev || cur.quality === 'sus2' || cur.quality === 'hdim' || rnd() > dna.suspensionRate) return null;
  const thirdPc = mod(cur.tonic + cur.root + (cur.quality === 'm' ? 3 : 4));
  const fourthPc = mod(cur.tonic + cur.root + 5);
  const rootPc = mod(cur.tonic + cur.root);
  const ninthPc = mod(cur.tonic + cur.root + 2);
  if (prev.pcs.includes(fourthPc) && cur.pcs.includes(thirdPc)) {
    return { kind: '4–3 Suspension', heldPc: fourthPc, resolvePc: thirdPc, resolveAt: 0.46 };
  }
  if (prev.pcs.includes(ninthPc) && !cur.ext.includes(2)) {
    return { kind: '9–8 Suspension', heldPc: ninthPc, resolvePc: rootPc, resolveAt: 0.44 };
  }
  return null;
}

const PERMS3: Array<[number, number, number]> = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

/**
 * Permutation-optimized 4-voice acoustic voicing obeying Lower-Interval Limits (LIL)
 * and classical counterpoint (penalizing parallel 5ths/8ves with the bass and minimizing total leap):
 * - Bass stays in [36..48] (C2..C3)
 * - Tenor never drops below bass + 7 (or bass + 12 when bass < E2), preventing muddy low 3rds
 * - Tension shapes inner-voice spread (open 10th when calm, warmer close voicing at peaks)
 */
export function voiceChord(
  c: GrammarChord,
  prevVoicing: [number, number, number, number] | null,
  tension = 0.3,
  voicingStyle: 'auto' | 'open' | 'close' | 'ethereal' | 'drop2' = 'auto',
): [number, number, number, number] {
  let bass = 36 + mod(c.bassPc);
  if (bass < 36) bass += 12;
  if (bass > 48) bass -= 12;
  if (prevVoicing) {
    const cands = [bass - 12, bass, bass + 12].filter((m) => m >= 36 && m <= 48);
    bass = cands.reduce((best, m) => (Math.abs(m - prevVoicing[0]) < Math.abs(best - prevVoicing[0]) ? m : best), bass);
  }

  const upperPcs = c.pcs.filter((p) => p !== c.bassPc);
  while (upperPcs.length < 3) upperPcs.push(c.bassPc);
  const threePcs = upperPcs.slice(0, 3);

  const defaultTargets =
    voicingStyle === 'open'
      ? [53, 64, 72]
      : voicingStyle === 'close'
        ? [54, 58, 62]
        : voicingStyle === 'ethereal'
          ? [60, 69, 77]
          : voicingStyle === 'drop2'
            ? [50, 62, 69]
            : tension < 0.45
              ? [53, 62, 69]
              : [55, 61, 67];

  const targets = prevVoicing && voicingStyle === 'auto' ? [prevVoicing[1], prevVoicing[2], prevVoicing[3]] : defaultTargets;
  const tenorFloor = bass < 40 ? bass + 12 : Math.max(50, bass + 7);
  const maxCeiling = voicingStyle === 'ethereal' ? 82 : 76;

  let bestUpper: [number, number, number] = [defaultTargets[0], defaultTargets[1], defaultTargets[2]];
  let bestCost = Infinity;

  for (const perm of PERMS3) {
    const u: number[] = [];
    for (let i = 0; i < 3; i++) {
      const pc = threePcs[perm[i]];
      let m = targets[i] + mod(pc - targets[i]);
      if (m - targets[i] > 6) m -= 12;
      const minM = i === 0 ? tenorFloor : 52;
      while (m < minM) m += 12;
      while (m > maxCeiling) m -= 12;
      while (u.some((x) => Math.abs(x - m) <= 1) && m + 12 <= maxCeiling + 2) m += 12;
      u.push(m);
    }
    u.sort((a, b) => a - b);
    if (u[0] < tenorFloor) continue;

    let cost = 0;
    for (let i = 0; i < 3; i++) {
      cost += Math.abs(u[i] - targets[i]);
      cost += Math.abs(u[i] - defaultTargets[i]) * (voicingStyle === 'auto' ? 0.14 : 0.45);
    }

    if (prevVoicing) {
      const bassMove = bass - prevVoicing[0];
      if (bassMove !== 0) {
        for (let i = 0; i < 3; i++) {
          const vMove = u[i] - prevVoicing[i + 1];
          if (Math.sign(vMove) === Math.sign(bassMove)) {
            const prevInt = mod(prevVoicing[i + 1] - prevVoicing[0]);
            const curInt = mod(u[i] - bass);
            if ((prevInt === 7 && curInt === 7) || (prevInt === 0 && curInt === 0)) {
              cost += 5.5;
            }
          }
        }
        const sopMove = u[2] - prevVoicing[3];
        if (Math.sign(sopMove) === -Math.sign(bassMove)) cost -= 1.2;
      }
    }

    if ((voicingStyle === 'open' || (voicingStyle === 'auto' && tension < 0.45)) && u[1] - bass >= 14 && u[1] - bass <= 17) {
      cost -= 0.9;
    }

    if (cost < bestCost) {
      bestCost = cost;
      bestUpper = [u[0], u[1], u[2]];
    }
  }

  return [bass, bestUpper[0], bestUpper[1], bestUpper[2]];
}

export function explainChordEvent(
  c: ComposedChord,
  sec: FormSection,
  k: number,
  N: number,
): { tag: string; why: string } {
  const sym = c.symbol;
  if (c.isPivot && c.pivotToTonic !== undefined && c.pivotToMode) {
    const dest = keyLabel(c.pivotToTonic, c.pivotToMode);
    return {
      tag: `Pivot Bridge → ${dest}`,
      why: `${sym} belongs comfortably to both tonal centers, guiding the ear smoothly into ${dest} without an abrupt jump.`,
    };
  }
  if (k === N - 1 && sec.cadence === 'deceptive') {
    return {
      tag: 'Deceptive Turn',
      why: `The music leaned toward home, then stepped sideways onto ${sym} — extending the ache for one more phrase.`,
    };
  }
  if (k === N - 1 && sec.cadence === 'plagal') {
    return {
      tag: 'Plagal Resolution',
      why: `A warm, unhurried sigh settling gently onto ${sym} without harsh dominant tension.`,
    };
  }
  if (k === N - 1 && sec.cadence === 'authentic') {
    return {
      tag: 'Authentic Arrival',
      why: `Full harmonic gravity resolves home onto ${sym} at the crest of the emotional arc.`,
    };
  }
  if (k === N - 1 && sec.cadence === 'half') {
    return {
      tag: 'Half Cadence · Question',
      why: `Resting openly on ${sym} leaves the phrase leaning forward, inviting the answering phrase to respond.`,
    };
  }
  if (c.suspension) {
    const held = noteName(c.suspension.heldPc, c.tonic, c.modeKey);
    const res = noteName(c.suspension.resolvePc, c.tonic, c.modeKey);
    return {
      tag: `${c.label} · ${c.suspension.kind}`,
      why: `${held} holds over from the previous chord, creating a tender ache before stepping gently down to ${res}.`,
    };
  }
  if (c.isMediant) {
    return {
      tag: 'Chromatic Mediant',
      why: `Neo-Riemannian shift to ${sym}: sharing a common tone darkens the color cinematically with minimal motion.`,
    };
  }
  if (c.pedalHeld) {
    return {
      tag: 'Tonic Pedal Point',
      why: `The bass anchors steadily on ${noteName(c.bassPc, c.tonic, c.modeKey)} while upper harmonies shift through ${sym}.`,
    };
  }
  return {
    tag: c.label,
    why: `Smooth voice-leading (${c.vlDist.toFixed(1)} st avg) into ${sym}, tracking the ${sec.label} section’s tension.`,
  };
}

export function chordAway(c: GrammarChord): number {
  return circleOfFifthsDistance(c.root);
}
