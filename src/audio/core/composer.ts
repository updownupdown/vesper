/**
 * Full Evening Composer: orchestrates Topographic Atlas waypoints, 3D Emotional Arcs,
 * Modal-Functional Grammar, 2-Chord Pivot Modulations, Single-Cell Motif Unity,
 * Proustian cross-stop callbacks, and Adaptive Musical Coda Sleep-Timer endings.
 */
import { buildFormSections } from './arc';
import { evaluateEvening } from './critic';
import {
  buildPalette,
  buildPivotBridge,
  chordAway,
  composePhraseChords,
  detectSuspension,
  explainChordEvent,
  formatChordSymbol,
  voiceChord,
  voiceLeadingDist,
} from './grammar';
import {
  clamp,
  lerp,
  mod,
  mulberry32,
  type ComposedChord,
  type ComposedEvening,
  type ComposedNote,
  type FormSection,
  type GrammarChord,
  type JourneyStop,
  type ModeKey,
  type VoiceKey,
} from './model';
import { composePhraseMelody, createMotifCell } from './motif';
import { blendAtlasAt, planAtlasWaypoints, VOICE_KEYS } from './worlds';

export interface ComposeOptions {
  homeX: number;
  homeY: number;
  /** 0 = stay home; 0.1..1.0 = wander through nearby or distant Atlas soundworlds. */
  wanderRadius: number;
  seed: number;
  /** Listener's Harmonic Gravity control (0..1; 0.5 = world's natural gravity). */
  gravityBias: number;
  /** Optional mode override ('auto' lets each Atlas stop choose its own mode). */
  modeOverride: ModeKey | 'auto';
  /** Optional user voice mix trims (-1..+1 relative offset, or absolute override). */
  voiceOverrides?: Partial<Record<VoiceKey, number>>;
  /** Optional pace multiplier (0.6 = faster .. 1.6 = slower). */
  paceScale?: number;
  /** When true, composes a gentle 35-second Adaptive Musical Coda ending cleanly in stillness. */
  sleepCoda?: boolean;
  /** Optional personal preference bias learned from "Moments That Moved Me" bookmarks. */
  tasteBias?: { chromaticDelta: number; suspensionDelta: number; gravityDelta: number };
}

export function composeEvening(opts: ComposeOptions): ComposedEvening {
  const rnd = mulberry32(opts.seed);
  const gravityScale = clamp(0.35 + opts.gravityBias * 1.25 + (opts.tasteBias?.gravityDelta ?? 0), 0.25, 1.65);
  const paceScale = clamp(opts.paceScale ?? 1.0, 0.6, 1.7);

  const waypoints = opts.sleepCoda
    ? [{ x: opts.homeX, y: opts.homeY }]
    : planAtlasWaypoints(opts.homeX, opts.homeY, opts.wanderRadius, opts.seed);

  const motif = createMotifCell(opts.seed, rnd);
  const stops: JourneyStop[] = [];
  const allSections: FormSection[] = [];
  const allChords: ComposedChord[] = [];
  const allMelody: ComposedNote[] = [];

  let t = 0;
  let prevChord: GrammarChord | null = null;
  let prevVoicing: [number, number, number, number] | null = null;
  let prevTonic = -1;
  let prevMode: ModeKey = 'aeolian';

  waypoints.forEach((wp, stopIdx) => {
    const spot = blendAtlasAt(wp.x, wp.y);
    const dna = {
      ...spot.dna,
      mode: opts.modeOverride === 'auto' ? spot.dna.mode : opts.modeOverride,
      chromaticism: clamp(spot.dna.chromaticism + (opts.tasteBias?.chromaticDelta ?? 0), 0, 0.95),
      suspensionRate: clamp(spot.dna.suspensionRate + (opts.tasteBias?.suspensionDelta ?? 0), 0.1, 0.95),
    };

    const mix = { ...spot.mix };
    if (opts.voiceOverrides) {
      for (const k of VOICE_KEYS) {
        if (opts.voiceOverrides[k] !== undefined) mix[k] = clamp(opts.voiceOverrides[k]!, 0, 1);
      }
    }

    const stopStart = t;
    const isFinalStop = stopIdx === waypoints.length - 1;
    const needsPivotIn = stopIdx > 0 && (spot.tonic !== prevTonic || dna.mode !== prevMode);
    const sections = buildFormSections(dna.form, stopIdx, {
      isFinalStop,
      needsPivotIn,
      sleepCoda: opts.sleepCoda,
    });

    const palette = buildPalette(spot.tonic, dna.mode, dna);

    for (const sec of sections) {
      // Intentional negative-space breath before stripped coda / Proustian return!
      if (sec.breathBefore && spot.breathSec > 0) {
        t += spot.breathSec;
      }
      const secStart = t;

      const rawSeq = sec.isPivot
        ? buildPivotBridge(prevTonic, prevMode, spot.tonic, dna.mode, dna)
        : composePhraseChords(palette, sec, prevChord, dna, gravityScale, rnd);

      const secChords: ComposedChord[] = [];
      const N = rawSeq.length;

      for (let k = 0; k < N; k++) {
        let c: GrammarChord = { ...rawSeq[k] };
        if (
          !sec.isPivot &&
          ((dna.pedalBias > 0.68 && sec.motifOp !== 'climax') || (sec.motifOp === 'fade' && k === N - 1))
        ) {
          if (k > 0 && rnd() < dna.pedalBias * 0.72) {
            c = { ...c, bass: 0, bassPc: mod(c.tonic), pedalHeld: true };
          }
        }

        const u = N > 1 ? k / (N - 1) : 1;
        const density = lerp(sec.d0, sec.d1, u);
        let targetTension = lerp(sec.t0, sec.t1, u);
        if (k === N - 1 && (sec.cadence === 'plagal' || sec.cadence === 'authentic')) targetTension = Math.min(targetTension, 0.16);
        else if (k === N - 2 && (sec.cadence === 'authentic' || sec.cadence === 'deceptive')) targetTension = Math.max(targetTension, 0.72);
        const intimacy = lerp(sec.i0, sec.i1, u);

        // Harmonic rhythm: cadential acceleration before arrival, broad breathing on arrival!
        let paceMul = 1.0;
        if (k === 0) paceMul = 1.12;
        else if (k === N - 2 && N >= 4) paceMul = 0.73;
        else if (k === N - 1 && (sec.cadence === 'authentic' || sec.cadence === 'plagal' || sec.cadence === 'deceptive')) {
          paceMul = 1.4;
        }
        if (sec.motifOp === 'fade') paceMul *= 1.28;
        const dur = dna.baseSec * paceMul * paceScale;

        const suspension = sec.isPivot ? null : detectSuspension(prevChord, c, dna, rnd);
        const voicing = voiceChord(c, prevVoicing, c.tension);
        const vlDist = prevChord ? voiceLeadingDist(prevChord, c) : 0;
        const symbol = formatChordSymbol(c);
        const isArrival =
          k === N - 1 && (sec.cadence === 'authentic' || sec.cadence === 'plagal' || sec.cadence === 'deceptive');
        const rubato = k === N - 2 && N >= 4 ? 1.14 : sec.motifOp === 'fade' ? 1.12 : 1.0;

        const composed: ComposedChord = {
          ...c,
          index: allChords.length,
          stopIndex: stopIdx,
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
        secChords.push(composed);
        prevChord = c;
        prevVoicing = voicing;
        t += dur;
      }

      sec.start = secStart;
      sec.end = t;
      allSections.push(sec);

      // Single-cell motif unifies all stops — on final stop's callback, the opening motif returns!
      const phraseNotes = composePhraseMelody(secChords, motif, sec, dna.tintinnabuli, dna.hemiola, rnd);
      allMelody.push(...phraseNotes);
    }

    stops.push({
      index: stopIdx,
      x: spot.x,
      y: spot.y,
      title: spot.title,
      subtitle: spot.subtitle,
      tonic: spot.tonic,
      dna,
      mix,
      space: spot.space,
      palette: spot.palette,
      flora: spot.flora,
      breathSec: spot.breathSec,
      startSec: stopStart,
      endSec: t,
      weights: spot.weights,
    });

    prevTonic = spot.tonic;
    prevMode = dna.mode;
  });

  const critic = evaluateEvening(allChords, allMelody, allSections);

  return {
    seed: opts.seed,
    homeX: opts.homeX,
    homeY: opts.homeY,
    wanderRadius: opts.wanderRadius,
    stops,
    sections: allSections,
    chords: allChords,
    melody: allMelody,
    motif,
    totalSec: t,
    critic,
    isSleepCoda: !!opts.sleepCoda,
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
