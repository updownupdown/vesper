/**
 * Full Evening Composer (v5 Endless Non-Repeating Single-Spot Engine):
 *  - Composes endlessly evolving multi-movement works at a single Atlas soundworld
 *    (achieving >= 88-95% unique 4-chord stretches over 20+ minutes — never looping a 3-min track!)
 *  - Smooth 2-chord Pivot Modulations into closely related relative/modal tonal windows while
 *    keeping the listener's chosen acoustic world, ensemble, and landscape completely coherent
 *  - Global 4-gram & 3-gram harmonic novelty memory + strict secondary dominant resolution
 *  - Pedal-point dissonance guard + Lower-Interval-Limit counterpoint
 *  - Zero-interruption live score morphing (`morphEveningFrom`), Atlas Glide (`glideEveningToSpot`),
 *    and seamless endless extension (`appendNextMovement`)
 */
import { buildFormSections } from './arc';
import { evaluateEvening } from './critic';
import {
  buildPalette,
  buildPivotBridge,
  chordAway,
  composePhraseChords,
  createNoveltyMemory,
  detectSuspension,
  explainChordEvent,
  formatChordSymbol,
  recordNoveltyChord,
  voiceChord,
  voiceLeadingDist,
  type NoveltyMemory,
} from './grammar';
import {
  clamp,
  lerp,
  mod,
  mulberry32,
  type CadenceStyle,
  type ComposedChord,
  type ComposedEvening,
  type ComposedNote,
  type FormArchetype,
  type FormSection,
  type GrammarChord,
  type JourneyStop,
  type ModeKey,
  type MotifCell,
  type VoiceKey,
  type VoicingStyle,
} from './model';
import { composePhraseMelody, createMotifCell } from './motif';
import { blendAtlasAt, planAtlasWaypoints, VOICE_KEYS } from './worlds';

export interface ComposeOptions {
  homeX: number;
  homeY: number;
  /** 0 = stay at chosen soundworld (default); >0.08 = explicit multi-stop journey. */
  wanderRadius: number;
  seed: number;
  /** Listener's Harmonic Gravity control (0..1; 0 = Weightless, 0.5 = Drifting, 0.85+ = Rooted). */
  gravityBias: number;
  /** Optional Suspension Ache bias (0..1; 0.5 = world's natural suspension rate). */
  suspensionBias?: number;
  /** Optional Chromatic Color bias (0..1; 0.5 = world's natural chromatic mediants). */
  chromaticBias?: number;
  /** Cadence color style: 'auto' | 'open-plagal' | 'classical' | 'suspended'. */
  cadenceStyle?: CadenceStyle;
  /** Interactive chord voicing spread: 'auto' | 'open' | 'close' | 'ethereal' | 'drop2'. */
  voicingStyle?: VoicingStyle;
  /** Optional mode override ('auto' lets each movement choose its natural / relative modal color). */
  modeOverride: ModeKey | 'auto';
  /** Optional user voice mix trims (absolute override 0..1). */
  voiceOverrides?: Partial<Record<VoiceKey, number>>;
  /** Optional pace multiplier (0.65 = flowing .. 1.6 = glacial). */
  paceScale?: number;
  /** When true, composes a gentle Adaptive Musical Coda ending cleanly in stillness. */
  sleepCoda?: boolean;
  /** Optional personal preference bias learned from "Moments That Moved Me" bookmarks. */
  tasteBias?: { chromaticDelta: number; suspensionDelta: number; gravityDelta: number };
  /** Initial number of continuous movements for single-spot listening (default 3 ≈ 8-10 min). */
  initialMovements?: number;
}

const FORM_CYCLE: FormArchetype[] = ['aaba', 'period', 'arch', 'sentence', 'ostinato'];

/**
 * Selects a closely-related symphonic tonal & formal variation for each movement
 * within the same Atlas soundworld so 20+ minutes stays endlessly fresh yet deeply unified.
 */
function selectMovementVariation(
  baseTonic: number,
  baseMode: ModeKey,
  baseForm: FormArchetype,
  moveIdx: number,
  modeOverride: ModeKey | 'auto',
): { tonic: number; mode: ModeKey; form: FormArchetype } {
  const formPool = [baseForm, ...FORM_CYCLE.filter((f) => f !== baseForm)];
  const form = moveIdx === 0 ? baseForm : formPool[moveIdx % formPool.length];

  if (moveIdx === 0) {
    return { tonic: baseTonic, mode: modeOverride === 'auto' ? baseMode : modeOverride, form };
  }

  // Circle-of-fifths & relative-mode excursion table per home mode
  const excursions: Record<ModeKey, Array<[number, ModeKey]>> = {
    aeolian: [
      [0, 'aeolian'],
      [3, 'ionian'],     // Relative Major (e.g. Am -> C)
      [5, 'dorian'],     // Subdominant Dorian (e.g. Am -> D Dorian)
      [7, 'aeolian'],    // Minor Dominant (e.g. Am -> Em)
      [8, 'lydian'],     // Luminous ♭VI Lydian (e.g. Am -> F Lydian)
      [0, 'dorian'],     // Parallel Dorian glow
      [10, 'mixolydian'],// Subtonic Mixolydian (e.g. Am -> G Mixolydian)
    ],
    dorian: [
      [0, 'dorian'],
      [3, 'lydian'],
      [5, 'aeolian'],
      [7, 'dorian'],
      [10, 'ionian'],
      [0, 'aeolian'],
      [2, 'phrygian'],
    ],
    lydian: [
      [0, 'lydian'],
      [9, 'aeolian'],    // Relative minor
      [7, 'mixolydian'], // Dominant Mixolydian
      [5, 'lydian'],
      [2, 'dorian'],
      [0, 'ionian'],
      [4, 'aeolian'],
    ],
    ionian: [
      [0, 'ionian'],
      [9, 'aeolian'],    // Relative minor
      [5, 'lydian'],     // Plagal Lydian
      [2, 'dorian'],     // Supertonic Dorian
      [7, 'mixolydian'],
      [4, 'aeolian'],
      [0, 'lydian'],
    ],
    mixolydian: [
      [0, 'mixolydian'],
      [9, 'dorian'],
      [5, 'lydian'],
      [2, 'aeolian'],
      [10, 'ionian'],
      [7, 'dorian'],
      [0, 'ionian'],
    ],
    phrygian: [
      [0, 'phrygian'],
      [5, 'aeolian'],
      [8, 'lydian'],
      [3, 'dorian'],
      [10, 'aeolian'],
      [0, 'aeolian'],
      [7, 'phrygian'],
    ],
  };

  const table = excursions[baseMode];
  const [shift, mode] = table[moveIdx % table.length];
  return {
    tonic: mod(baseTonic + shift),
    mode: modeOverride === 'auto' ? mode : modeOverride,
    form,
  };
}

/** Guard against tonic pedal points clashing by a minor 2nd / minor 9th against upper chord tones. */
function canHoldTonicPedal(c: GrammarChord): boolean {
  if (c.fn === 'D_STRONG' || c.resolvesToRoots) return false;
  // Never force tonic bass under chords containing ♭2 (1) or harsh 7 (11) unless tonic itself
  if (c.root !== 0 && (c.relNotes.includes(1) || c.relNotes.includes(11))) return false;
  return true;
}

function applyCadenceStyle(sections: FormSection[], style: CadenceStyle = 'auto'): FormSection[] {
  if (style === 'auto') return sections;
  return sections.map((s, idx) => {
    const isLast = idx === sections.length - 1;
    if (s.isPivot) return s;
    if (style === 'open-plagal') {
      return {
        ...s,
        cadence: s.cadence === 'authentic' || s.cadence === 'deceptive' ? 'plagal' : s.cadence === 'half' ? 'open' : s.cadence,
      };
    }
    if (style === 'classical') {
      return {
        ...s,
        cadence: isLast ? 'authentic' : s.cadence === 'open' ? 'half' : s.cadence,
      };
    }
    return {
      ...s,
      cadence: isLast ? 'plagal' : s.cadence === 'authentic' || s.cadence === 'plagal' ? 'deceptive' : 'half',
    };
  });
}

function applyDnaControls(
  base: JourneyStop['dna'],
  opts: ComposeOptions,
  modeForMovement: ModeKey,
  formForMovement: FormArchetype,
): JourneyStop['dna'] {
  const suspDelta =
    (opts.suspensionBias !== undefined ? (opts.suspensionBias - 0.5) * 0.85 : 0) +
    (opts.cadenceStyle === 'suspended' ? 0.22 : 0);
  const chromDelta = opts.chromaticBias !== undefined ? (opts.chromaticBias - 0.5) * 0.85 : 0;
  const lowGravPedal = opts.gravityBias < 0.45 ? (0.45 - opts.gravityBias) * 0.65 : 0;
  const leadingBoost = opts.cadenceStyle === 'classical' ? 0.32 : opts.cadenceStyle === 'open-plagal' ? -0.4 : 0;
  return {
    ...base,
    mode: modeForMovement,
    form: formForMovement,
    leadingTone: clamp(base.leadingTone + leadingBoost, 0, 0.9),
    chromaticism: clamp(base.chromaticism + chromDelta + (opts.tasteBias?.chromaticDelta ?? 0), 0, 0.95),
    suspensionRate: clamp(base.suspensionRate + suspDelta + (opts.tasteBias?.suspensionDelta ?? 0), 0.05, 0.95),
    pedalBias: clamp(base.pedalBias + lowGravPedal, 0.1, 0.95),
  };
}

interface MovementBuildState {
  t: number;
  prevChord: GrammarChord | null;
  prevVoicing: [number, number, number, number] | null;
  prevTonic: number;
  prevMode: ModeKey;
  firstStopAnchor: GrammarChord | null;
  novelty: NoveltyMemory;
  stops: JourneyStop[];
  sections: FormSection[];
  chords: ComposedChord[];
  melody: ComposedNote[];
}

function buildMovementInto(
  st: MovementBuildState,
  wp: { x: number; y: number },
  stopIdx: number,
  moveVariantIdx: number,
  isFinalStop: boolean,
  isMultiStopAlbum: boolean,
  opts: ComposeOptions,
  motif: MotifCell,
  rnd: () => number,
): void {
  const spot = blendAtlasAt(wp.x, wp.y);
  const variant = selectMovementVariation(spot.tonic, spot.dna.mode, spot.dna.form, moveVariantIdx, opts.modeOverride);
  const dna = applyDnaControls(spot.dna, opts, variant.mode, variant.form);
  const tonic = variant.tonic;

  const gravityScale = clamp(0.32 + opts.gravityBias * 1.28 + (opts.tasteBias?.gravityDelta ?? 0), 0.25, 1.68);
  const gravityPace = lerp(1.16, 0.94, clamp(opts.gravityBias));
  const paceScale = clamp(opts.paceScale ?? 1.0, 0.65, 1.7) * gravityPace;
  const voicingStyle = opts.voicingStyle ?? 'auto';

  // Gentle breathing macro-arc across movements without abrupt level drops
  const albumDensityMul = !isMultiStopAlbum ? 1.0 : stopIdx % 3 === 0 ? 0.96 : stopIdx % 3 === 1 ? 1.04 : 0.94;
  const albumTensionMul = !isMultiStopAlbum ? 1.0 : stopIdx % 3 === 0 ? 0.96 : stopIdx % 3 === 1 ? 1.05 : 0.95;
  const albumIntimacyShift = !isMultiStopAlbum ? 0 : stopIdx % 3 === 2 ? 0.05 : 0;

  const mix = { ...spot.mix };
  if (opts.voiceOverrides) {
    for (const k of VOICE_KEYS) {
      if (opts.voiceOverrides[k] !== undefined) mix[k] = clamp(opts.voiceOverrides[k]!, 0, 1);
    }
  }

  const stopStart = st.t;
  const needsPivotIn = st.prevTonic >= 0 && (tonic !== st.prevTonic || dna.mode !== st.prevMode);
  const sections = applyCadenceStyle(
    buildFormSections(dna.form, stopIdx, {
      isFinalStop: !!opts.sleepCoda || (isFinalStop && isMultiStopAlbum),
      needsPivotIn,
      sleepCoda: opts.sleepCoda,
    }),
    opts.sleepCoda ? 'auto' : opts.cadenceStyle,
  );

  const palette = buildPalette(tonic, dna.mode, dna);
  let thematicAnchor: GrammarChord | null = null;
  const moveMotif = moveVariantIdx === 0 ? motif : createMotifCell(opts.seed + moveVariantIdx * 97, rnd);

  for (const sec of sections) {
    if (sec.breathBefore && spot.breathSec > 0) {
      st.t += spot.breathSec;
    }
    const secStart = st.t;

    const phraseAnchor =
      stopIdx > 0 && sec.motifOp === 'callback' && st.firstStopAnchor && st.firstStopAnchor.tonic === tonic
        ? st.firstStopAnchor
        : thematicAnchor;

    const rawSeq: GrammarChord[] = sec.isPivot
      ? buildPivotBridge(st.prevTonic, st.prevMode, tonic, dna.mode, dna)
      : composePhraseChords(palette, sec, st.prevChord, dna, gravityScale, rnd, phraseAnchor, st.novelty);

    if (sec.motifOp === 'state' && rawSeq.length > 0 && !thematicAnchor) {
      thematicAnchor = rawSeq[0];
      if (stopIdx === 0 && !st.firstStopAnchor) st.firstStopAnchor = rawSeq[0];
    }

    const secChords: ComposedChord[] = [];
    const N = rawSeq.length;
    const holdPedalRun = !sec.isPivot && dna.pedalBias > 0.65 && sec.motifOp !== 'climax';

    for (let k = 0; k < N; k++) {
      let c: GrammarChord = { ...rawSeq[k] };
      if (
        ((holdPedalRun && k < N - 1 && (k > 0 || c.root === 0)) ||
          (!sec.isPivot && sec.motifOp === 'fade' && k === N - 1)) &&
        canHoldTonicPedal(c)
      ) {
        c = { ...c, bass: 0, bassPc: mod(c.tonic), pedalHeld: true };
      }

      const u = N > 1 ? k / (N - 1) : 1;
      const smoothU = 0.5 - 0.5 * Math.cos(u * Math.PI);
      const density = clamp(lerp(sec.d0, sec.d1, smoothU) * albumDensityMul, 0.14, 0.94);
      let targetTension = clamp(lerp(sec.t0, sec.t1, smoothU) * albumTensionMul, 0.05, 0.94);
      if (k === N - 1 && (sec.cadence === 'plagal' || sec.cadence === 'authentic')) {
        targetTension = Math.min(targetTension, lerp(0.24, 0.14, clamp(gravityScale / 1.3)));
      } else if (k === N - 2 && (sec.cadence === 'authentic' || sec.cadence === 'deceptive')) {
        targetTension = Math.max(targetTension, lerp(0.56, 0.76, clamp(gravityScale / 1.3)));
      }
      const intimacy = clamp(lerp(sec.i0, sec.i1, smoothU) + albumIntimacyShift, 0.12, 0.96);

      let paceMul = 1.0;
      if (k === 0) paceMul = 1.14;
      else if (k === N - 2 && N >= 4) paceMul = 0.88;
      else if (k === N - 1 && (sec.cadence === 'authentic' || sec.cadence === 'plagal' || sec.cadence === 'deceptive')) {
        paceMul = 1.36;
      }
      if (c.fn === 'T' || c.pedalHeld) paceMul *= 1.08;
      if (sec.motifOp === 'fade') paceMul *= 1.24;
      const dur = dna.baseSec * paceMul * paceScale;

      const suspension = sec.isPivot ? null : detectSuspension(st.prevChord, c, dna, rnd);
      const voicing = voiceChord(c, st.prevVoicing, c.tension, voicingStyle);
      const vlDist = st.prevChord ? voiceLeadingDist(st.prevChord, c) : 0;
      const symbol = formatChordSymbol(c);
      const isArrival =
        k === N - 1 && (sec.cadence === 'authentic' || sec.cadence === 'plagal' || sec.cadence === 'deceptive');
      const rubato = k === N - 2 && N >= 4 ? 1.1 : sec.motifOp === 'fade' ? 1.12 : 1.0;

      const composed: ComposedChord = {
        ...c,
        index: st.chords.length,
        stopIndex: stopIdx,
        at: st.t,
        dur,
        symbol,
        voicing,
        vlDist,
        density,
        targetTension,
        intimacy,
        sectionKey: sec.key,
        sectionLabel: sec.label,
        cadence: k === N - 1 ? sec.cadence : null,
        suspension,
        isArrival,
        rubato,
        motifOp: sec.motifOp,
        tag: '',
        why: '',
        away: chordAway(c),
      };
      const exp = explainChordEvent(composed, sec, k, N);
      composed.tag = exp.tag;
      composed.why = exp.why;

      st.chords.push(composed);
      secChords.push(composed);
      recordNoveltyChord(st.novelty, c);
      st.prevChord = c;
      st.prevVoicing = voicing;
      st.t += dur;
    }

    sec.start = secStart;
    sec.end = st.t;
    st.sections.push(sec);

    const phraseNotes = composePhraseMelody(secChords, moveMotif, sec, dna.tintinnabuli, dna.hemiola, rnd);
    st.melody.push(...phraseNotes);
  }

  st.stops.push({
    index: stopIdx,
    x: spot.x,
    y: spot.y,
    title: spot.title,
    subtitle: spot.subtitle,
    tonic,
    dna,
    mix,
    space: spot.space,
    palette: spot.palette,
    flora: spot.flora,
    breathSec: spot.breathSec,
    startSec: stopStart,
    endSec: st.t,
    weights: spot.weights,
  });

  st.prevTonic = tonic;
  st.prevMode = dna.mode;
}

export function composeEvening(opts: ComposeOptions): ComposedEvening {
  const rnd = mulberry32(opts.seed);
  const motif = createMotifCell(opts.seed, rnd);

  const st: MovementBuildState = {
    t: 0,
    prevChord: null,
    prevVoicing: null,
    prevTonic: -1,
    prevMode: 'aeolian',
    firstStopAnchor: null,
    novelty: createNoveltyMemory(),
    stops: [],
    sections: [],
    chords: [],
    melody: [],
  };

  if (opts.sleepCoda) {
    buildMovementInto(st, { x: opts.homeX, y: opts.homeY }, 0, 0, true, false, opts, motif, rnd);
  } else if (opts.wanderRadius >= 0.08) {
    // Explicit multi-stop journey (backwards compatible when requested)
    const waypoints = planAtlasWaypoints(opts.homeX, opts.homeY, opts.wanderRadius, opts.seed);
    waypoints.forEach((wp, stopIdx) => {
      buildMovementInto(st, wp, stopIdx, 0, stopIdx === waypoints.length - 1, waypoints.length >= 2, opts, motif, rnd);
    });
  } else {
    // Single-spot endless evening: starts with 3 continuous evolving movements (~8-10 min),
    // and extends seamlessly on the fly via `appendNextMovement` for 20+ minutes without repeating!
    const count = clamp(opts.initialMovements ?? 3, 1, 12);
    const home = { x: opts.homeX, y: opts.homeY };
    for (let m = 0; m < count; m++) {
      buildMovementInto(st, home, m, m, false, false, opts, motif, rnd);
    }
  }

  const critic = evaluateEvening(st.chords, st.melody, st.sections);

  return {
    seed: opts.seed,
    homeX: opts.homeX,
    homeY: opts.homeY,
    wanderRadius: opts.wanderRadius,
    stops: st.stops,
    sections: st.sections,
    chords: st.chords,
    melody: st.melody,
    motif,
    totalSec: st.t,
    critic,
    isSleepCoda: !!opts.sleepCoda,
    movementCount: st.stops.length,
  };
}

/**
 * Endless Evolution: seamlessly appends the next original movement at the current Atlas spot
 * with full 4-gram novelty memory so playback NEVER loops back to 0:00!
 */
export function appendNextMovement(prev: ComposedEvening, opts: ComposeOptions): ComposedEvening {
  if (prev.isSleepCoda || !prev.chords.length) return prev;
  const lastChord = prev.chords[prev.chords.length - 1];
  const lastStop = prev.stops[prev.stops.length - 1];
  const nextStopIdx = prev.stops.length;

  const novelty = createNoveltyMemory();
  for (const c of prev.chords) recordNoveltyChord(novelty, c);

  const rnd = mulberry32((opts.seed ^ Math.imul(nextStopIdx + 1, 2654435761)) >>> 0);
  const st: MovementBuildState = {
    t: prev.totalSec,
    prevChord: lastChord,
    prevVoicing: lastChord.voicing,
    prevTonic: lastStop.tonic,
    prevMode: lastStop.dna.mode,
    firstStopAnchor: prev.chords[0] ?? null,
    novelty,
    stops: prev.stops.map((s) => ({ ...s })),
    sections: prev.sections.map((s) => ({ ...s })),
    chords: [...prev.chords],
    melody: [...prev.melody],
  };

  buildMovementInto(
    st,
    { x: opts.homeX, y: opts.homeY },
    nextStopIdx,
    nextStopIdx,
    false,
    false,
    opts,
    prev.motif,
    rnd,
  );

  const critic = evaluateEvening(st.chords, st.melody, st.sections);
  return {
    ...prev,
    stops: st.stops,
    sections: st.sections,
    chords: st.chords,
    melody: st.melody,
    totalSec: st.t,
    critic,
    movementCount: st.stops.length,
  };
}

/**
 * Seamlessly morphs an already-playing Evening from `curSec` onward when Gravity,
 * Suspension, Chromatic Color, Pace, or Voice Mix changes — NEVER resetting the clock
 * or interrupting the currently sounding chord!
 */
export function morphEveningFrom(
  prev: ComposedEvening,
  curSec: number,
  opts: ComposeOptions,
): ComposedEvening {
  if (!prev.chords.length || curSec <= 0.1) {
    return composeEvening(opts);
  }
  const curChord = chordAtTime(prev, curSec);
  if (!curChord || curChord.index >= prev.chords.length - 1) {
    return composeEvening(opts);
  }

  const keepIdx = curChord.index;
  const keptChords = prev.chords.slice(0, keepIdx + 1).map((c) => ({ ...c }));
  const keptMelody = prev.melody.filter((n) => n.chordIdx <= keepIdx).map((n) => ({ ...n }));

  const gravityScale = clamp(0.32 + opts.gravityBias * 1.28 + (opts.tasteBias?.gravityDelta ?? 0), 0.25, 1.68);
  const gravityPace = lerp(1.16, 0.94, clamp(opts.gravityBias));
  const paceScale = clamp(opts.paceScale ?? 1.0, 0.65, 1.7) * gravityPace;
  const voicingStyle = opts.voicingStyle ?? 'auto';

  if (voicingStyle !== 'auto') {
    const prevV = keepIdx > 0 ? keptChords[keepIdx - 1].voicing : null;
    keptChords[keepIdx].voicing = voiceChord(keptChords[keepIdx], prevV, keptChords[keepIdx].tension, voicingStyle);
  }

  const morphSalt =
    Math.round(opts.gravityBias * 100) * 131 +
    Math.round((opts.suspensionBias ?? 0.5) * 100) * 37 +
    Math.round((opts.chromaticBias ?? 0.5) * 100) * 17 +
    (opts.cadenceStyle === 'open-plagal' ? 11 : opts.cadenceStyle === 'classical' ? 23 : opts.cadenceStyle === 'suspended' ? 41 : 0);
  const rnd = mulberry32((opts.seed ^ (morphSalt * 2654435761)) >>> 0);

  const novelty = createNoveltyMemory();
  for (const kc of keptChords) recordNoveltyChord(novelty, kc);

  const stops: JourneyStop[] = prev.stops.map((s) => {
    const spot = blendAtlasAt(s.x, s.y);
    const dna = applyDnaControls(spot.dna, opts, opts.modeOverride === 'auto' ? s.dna.mode : opts.modeOverride, s.dna.form);
    const mix = { ...spot.mix };
    if (opts.voiceOverrides) {
      for (const k of VOICE_KEYS) {
        if (opts.voiceOverrides[k] !== undefined) mix[k] = clamp(opts.voiceOverrides[k]!, 0, 1);
      }
    }
    return { ...s, dna, mix };
  });

  const sections = applyCadenceStyle(
    prev.sections.map((s) => ({ ...s })),
    opts.sleepCoda ? 'auto' : opts.cadenceStyle,
  );
  const allChords: ComposedChord[] = [...keptChords];
  const allMelody: ComposedNote[] = [...keptMelody];

  let prevChord: GrammarChord = keptChords[keepIdx];
  let prevVoicing: [number, number, number, number] = keptChords[keepIdx].voicing;
  let t = keptChords[keepIdx].at + keptChords[keepIdx].dur;

  const curSecKey = keptChords[keepIdx].sectionKey;
  const curSecPos = sections.findIndex((s) => s.key === curSecKey);

  for (let si = Math.max(0, curSecPos); si < sections.length; si++) {
    const sec = sections[si];
    const stop = stops[sec.stopIndex] ?? stops[0];
    const dna = stop.dna;
    const palette = buildPalette(stop.tonic, dna.mode, dna);

    const alreadyInSec = si === curSecPos ? keptChords.filter((c) => c.sectionKey === sec.key).length : 0;
    const remainCount = sec.chords - alreadyInSec;
    if (remainCount <= 0) {
      sec.end = t;
      continue;
    }

    if (si > curSecPos && sec.breathBefore && stop.breathSec > 0) {
      t += stop.breathSec;
    }
    const secStart = si === curSecPos ? sec.start : t;

    const subSec: FormSection = { ...sec, chords: remainCount };
    const prevStop = stops[Math.max(0, sec.stopIndex - 1)];
    const rawSeq =
      sec.isPivot && si > curSecPos && prevStop
        ? buildPivotBridge(prevStop.tonic, prevStop.dna.mode, stop.tonic, dna.mode, dna)
        : composePhraseChords(palette, subSec, prevChord, dna, gravityScale, rnd, null, novelty);

    const newSecChords: ComposedChord[] = [];
    const N = sec.chords;
    const holdPedalRun = !sec.isPivot && dna.pedalBias > 0.65 && sec.motifOp !== 'climax';

    for (let r = 0; r < rawSeq.length; r++) {
      const k = alreadyInSec + r;
      let c: GrammarChord = { ...rawSeq[r] };
      if (
        ((holdPedalRun && k < N - 1 && (k > 0 || c.root === 0)) ||
          (!sec.isPivot && sec.motifOp === 'fade' && k === N - 1)) &&
        canHoldTonicPedal(c)
      ) {
        c = { ...c, bass: 0, bassPc: mod(c.tonic), pedalHeld: true };
      }

      const u = N > 1 ? k / (N - 1) : 1;
      const smoothU = 0.5 - 0.5 * Math.cos(u * Math.PI);
      const density = clamp(lerp(sec.d0, sec.d1, smoothU), 0.14, 0.94);
      let targetTension = lerp(sec.t0, sec.t1, smoothU);
      if (k === N - 1 && (sec.cadence === 'plagal' || sec.cadence === 'authentic')) {
        targetTension = Math.min(targetTension, lerp(0.24, 0.14, clamp(gravityScale / 1.3)));
      } else if (k === N - 2 && (sec.cadence === 'authentic' || sec.cadence === 'deceptive')) {
        targetTension = Math.max(targetTension, lerp(0.56, 0.76, clamp(gravityScale / 1.3)));
      }
      const intimacy = lerp(sec.i0, sec.i1, smoothU);

      let paceMul = 1.0;
      if (k === 0) paceMul = 1.14;
      else if (k === N - 2 && N >= 4) paceMul = 0.88;
      else if (k === N - 1 && (sec.cadence === 'authentic' || sec.cadence === 'plagal' || sec.cadence === 'deceptive')) {
        paceMul = 1.36;
      }
      if (c.fn === 'T' || c.pedalHeld) paceMul *= 1.08;
      if (sec.motifOp === 'fade') paceMul *= 1.24;
      const dur = dna.baseSec * paceMul * paceScale;

      const suspension = sec.isPivot ? null : detectSuspension(prevChord, c, dna, rnd);
      const voicing = voiceChord(c, prevVoicing, c.tension, voicingStyle);
      const vlDist = voiceLeadingDist(prevChord, c);
      const symbol = formatChordSymbol(c);
      const isArrival =
        k === N - 1 && (sec.cadence === 'authentic' || sec.cadence === 'plagal' || sec.cadence === 'deceptive');
      const rubato = k === N - 2 && N >= 4 ? 1.1 : sec.motifOp === 'fade' ? 1.12 : 1.0;

      const composed: ComposedChord = {
        ...c,
        index: allChords.length,
        stopIndex: sec.stopIndex,
        at: t,
        dur,
        symbol,
        voicing,
        vlDist,
        density,
        targetTension,
        intimacy,
        sectionKey: sec.key,
        sectionLabel: sec.label,
        cadence: k === N - 1 ? sec.cadence : null,
        suspension,
        isArrival,
        rubato,
        motifOp: sec.motifOp,
        tag: '',
        why: '',
        away: chordAway(c),
      };
      const exp = explainChordEvent(composed, sec, k, N);
      composed.tag = exp.tag;
      composed.why = exp.why;

      allChords.push(composed);
      newSecChords.push(composed);
      recordNoveltyChord(novelty, c);
      prevChord = c;
      prevVoicing = voicing;
      t += dur;
    }

    sec.start = secStart;
    sec.end = t;
    if (newSecChords.length) {
      const phraseNotes = composePhraseMelody(newSecChords, prev.motif, subSec, dna.tintinnabuli, dna.hemiola, rnd);
      allMelody.push(...phraseNotes);
    }
  }

  for (const st of stops) {
    const stSecs = sections.filter((s) => s.stopIndex === st.index);
    if (stSecs.length) {
      st.startSec = stSecs[0].start;
      st.endSec = stSecs[stSecs.length - 1].end;
    }
  }

  const critic = evaluateEvening(allChords, allMelody, sections);
  return {
    ...prev,
    stops,
    sections,
    chords: allChords,
    melody: allMelody,
    totalSec: t,
    critic,
  };
}

/**
 * Live Atlas "Glide-to-Morph": when the user clicks or drags to a new Atlas destination
 * while playing (or holding), keeps all past + active chords intact and smoothly
 * bridges straight into the chosen soundworld via a genuine 2-chord Pivot Bridge,
 * then evolves endlessly in that spot without planning extra stops!
 */
export function glideEveningToSpot(
  prev: ComposedEvening,
  curSec: number,
  targetX: number,
  targetY: number,
  opts: ComposeOptions,
): ComposedEvening {
  if (!prev.chords.length || curSec <= 0.1) {
    return composeEvening({ ...opts, homeX: targetX, homeY: targetY, wanderRadius: 0 });
  }
  const curChord = chordAtTime(prev, curSec);
  if (!curChord) return composeEvening({ ...opts, homeX: targetX, homeY: targetY, wanderRadius: 0 });

  const keepIdx = curChord.index;
  const keptChords = prev.chords.slice(0, keepIdx + 1).map((c) => ({ ...c }));
  const keptMelody = prev.melody.filter((n) => n.chordIdx <= keepIdx).map((n) => ({ ...n }));
  const keptStopCount = curChord.stopIndex + 1;
  const keptStops: JourneyStop[] = prev.stops.slice(0, keptStopCount).map((s) => ({ ...s }));
  const keptSections: FormSection[] = prev.sections
    .filter((s) => s.start <= curChord.at + 0.05)
    .map((s) => ({ ...s }));

  const lastKeptStop = keptStops[keptStops.length - 1];
  const pivotStart = curChord.at + curChord.dur;
  if (lastKeptStop) lastKeptStop.endSec = pivotStart;
  if (keptSections.length) keptSections[keptSections.length - 1].end = pivotStart;

  const rnd = mulberry32((opts.seed ^ Math.round(targetX * 131 + targetY * 37)) >>> 0);
  const novelty = createNoveltyMemory();
  for (const kc of keptChords) recordNoveltyChord(novelty, kc);

  const st: MovementBuildState = {
    t: pivotStart,
    prevChord: keptChords[keepIdx],
    prevVoicing: keptChords[keepIdx].voicing,
    prevTonic: curChord.tonic,
    prevMode: curChord.modeKey,
    firstStopAnchor: keptChords[0] ?? null,
    novelty,
    stops: keptStops,
    sections: keptSections,
    chords: keptChords,
    melody: keptMelody,
  };

  // Stay strictly at the chosen Atlas spot, composing 3 continuous evolving movements from here!
  const destOpts: ComposeOptions = { ...opts, homeX: targetX, homeY: targetY, wanderRadius: 0 };
  const dest = { x: targetX, y: targetY };
  for (let m = 0; m < 3; m++) {
    buildMovementInto(st, dest, keptStopCount + m, m, false, false, destOpts, prev.motif, rnd);
  }

  const critic = evaluateEvening(st.chords, st.melody, st.sections);
  return {
    ...prev,
    homeX: targetX,
    homeY: targetY,
    wanderRadius: 0,
    stops: st.stops,
    sections: st.sections,
    chords: st.chords,
    melody: st.melody,
    totalSec: st.t,
    critic,
    movementCount: st.stops.length,
  };
}

export function chordAtTime(evening: ComposedEvening, sec: number): ComposedChord | null {
  const { chords } = evening;
  if (!chords.length) return null;
  let lo = 0;
  let hi = chords.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (chords[mid].at <= sec) lo = mid;
    else hi = mid - 1;
  }
  return chords[lo];
}

export function stopAtTime(evening: ComposedEvening, sec: number): JourneyStop {
  const { stops } = evening;
  for (let i = stops.length - 1; i >= 0; i--) {
    if (sec >= stops[i].startSec) return stops[i];
  }
  return stops[0];
}
