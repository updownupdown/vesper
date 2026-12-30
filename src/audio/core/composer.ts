/**
 * Full Evening Composer: orchestrates Topographic Atlas waypoints, C1-continuous 3D Emotional Arcs,
 * Modal-Functional Grammar, 2-Chord Pivot Modulations, Single-Cell Motif Unity,
 * Proustian cross-stop callbacks, Adaptive Musical Coda Sleep-Timer endings,
 * and zero-interruption live score morphing (`morphEveningFrom`).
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
  type CadenceStyle,
  type ComposedChord,
  type ComposedEvening,
  type ComposedNote,
  type FormSection,
  type GrammarChord,
  type JourneyStop,
  type ModeKey,
  type VoiceKey,
  type VoicingStyle,
} from './model';
import { composePhraseMelody, createMotifCell } from './motif';
import { blendAtlasAt, planAtlasWaypoints, VOICE_KEYS } from './worlds';

export interface ComposeOptions {
  homeX: number;
  homeY: number;
  /** 0 = stay home; 0.1..1.0 = wander through nearby or distant Atlas soundworlds. */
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
  /** Optional mode override ('auto' lets each Atlas stop choose its own mode). */
  modeOverride: ModeKey | 'auto';
  /** Optional user voice mix trims (absolute override 0..1). */
  voiceOverrides?: Partial<Record<VoiceKey, number>>;
  /** Optional pace multiplier (0.65 = flowing .. 1.6 = glacial). */
  paceScale?: number;
  /** When true, composes a gentle Adaptive Musical Coda ending cleanly in stillness. */
  sleepCoda?: boolean;
  /** Optional personal preference bias learned from "Moments That Moved Me" bookmarks. */
  tasteBias?: { chromaticDelta: number; suspensionDelta: number; gravityDelta: number };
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
    // 'suspended': favor half / deceptive cadences that keep yearning gently
    return {
      ...s,
      cadence: isLast ? 'plagal' : s.cadence === 'authentic' || s.cadence === 'plagal' ? 'deceptive' : 'half',
    };
  });
}

function applyDnaControls(
  base: JourneyStop['dna'],
  opts: ComposeOptions,
): JourneyStop['dna'] {
  const suspDelta =
    (opts.suspensionBias !== undefined ? (opts.suspensionBias - 0.5) * 0.85 : 0) +
    (opts.cadenceStyle === 'suspended' ? 0.22 : 0);
  const chromDelta = opts.chromaticBias !== undefined ? (opts.chromaticBias - 0.5) * 0.85 : 0;
  const lowGravPedal = opts.gravityBias < 0.45 ? (0.45 - opts.gravityBias) * 0.65 : 0;
  const leadingBoost = opts.cadenceStyle === 'classical' ? 0.32 : opts.cadenceStyle === 'open-plagal' ? -0.4 : 0;
  return {
    ...base,
    mode: opts.modeOverride === 'auto' ? base.mode : opts.modeOverride,
    leadingTone: clamp(base.leadingTone + leadingBoost, 0, 0.9),
    chromaticism: clamp(base.chromaticism + chromDelta + (opts.tasteBias?.chromaticDelta ?? 0), 0, 0.95),
    suspensionRate: clamp(base.suspensionRate + suspDelta + (opts.tasteBias?.suspensionDelta ?? 0), 0.05, 0.95),
    pedalBias: clamp(base.pedalBias + lowGravPedal, 0.1, 0.95),
  };
}

export function composeEvening(opts: ComposeOptions): ComposedEvening {
  const rnd = mulberry32(opts.seed);
  const gravityScale = clamp(0.32 + opts.gravityBias * 1.28 + (opts.tasteBias?.gravityDelta ?? 0), 0.25, 1.68);
  const gravityPace = lerp(1.16, 0.94, clamp(opts.gravityBias));
  const paceScale = clamp(opts.paceScale ?? 1.0, 0.65, 1.7) * gravityPace;
  const voicingStyle = opts.voicingStyle ?? 'auto';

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
  let firstStopAnchor: GrammarChord | null = null;

  waypoints.forEach((wp, stopIdx) => {
    const spot = blendAtlasAt(wp.x, wp.y);
    const dna = applyDnaControls(spot.dna, opts);

    // Macro-Evening Album Arc across multi-stop journeys (Exposition -> Deeper Climax -> Reflective Return)
    const multi = waypoints.length >= 2;
    const isFirstStop = stopIdx === 0;
    const isFinalStop = stopIdx === waypoints.length - 1;
    const albumDensityMul = !multi ? 1.0 : isFirstStop ? 0.92 : isFinalStop ? 0.88 : 1.08;
    const albumTensionMul = !multi ? 1.0 : isFirstStop ? 0.94 : isFinalStop ? 0.90 : 1.06;
    const albumIntimacyShift = !multi ? 0 : isFirstStop ? 0.04 : isFinalStop ? 0.08 : -0.05;

    const mix = { ...spot.mix };
    if (opts.voiceOverrides) {
      for (const k of VOICE_KEYS) {
        if (opts.voiceOverrides[k] !== undefined) mix[k] = clamp(opts.voiceOverrides[k]!, 0, 1);
      }
    }

    const stopStart = t;
    const needsPivotIn = stopIdx > 0 && (spot.tonic !== prevTonic || dna.mode !== prevMode);
    const sections = applyCadenceStyle(
      buildFormSections(dna.form, stopIdx, {
        isFinalStop,
        needsPivotIn,
        sleepCoda: opts.sleepCoda,
      }),
      opts.sleepCoda ? 'auto' : opts.cadenceStyle,
    );

    const palette = buildPalette(spot.tonic, dna.mode, dna);
    let thematicAnchor: GrammarChord | null = null;

    for (const sec of sections) {
      if (sec.breathBefore && spot.breathSec > 0) {
        t += spot.breathSec;
      }
      const secStart = t;

      // Proustian callback: on the final stop's reflective callback, quote Stop I's opening harmony if compatible
      const phraseAnchor =
        isFinalStop && sec.motifOp === 'callback' && firstStopAnchor && firstStopAnchor.tonic === spot.tonic
          ? firstStopAnchor
          : thematicAnchor;

      const rawSeq: GrammarChord[] = sec.isPivot
        ? buildPivotBridge(prevTonic, prevMode, spot.tonic, dna.mode, dna)
        : composePhraseChords(palette, sec, prevChord, dna, gravityScale, rnd, phraseAnchor);

      if (sec.motifOp === 'state' && rawSeq.length > 0 && !thematicAnchor) {
        thematicAnchor = rawSeq[0];
        if (isFirstStop && !firstStopAnchor) firstStopAnchor = rawSeq[0];
      }

      const secChords: ComposedChord[] = [];
      const N = rawSeq.length;
      const holdPedalRun = !sec.isPivot && dna.pedalBias > 0.65 && sec.motifOp !== 'climax';

      for (let k = 0; k < N; k++) {
        let c: GrammarChord = { ...rawSeq[k] };
        if (
          (holdPedalRun && k < N - 1 && (k > 0 || c.root === 0)) ||
          (!sec.isPivot && sec.motifOp === 'fade' && k === N - 1)
        ) {
          c = { ...c, bass: 0, bassPc: mod(c.tonic), pedalHeld: true };
        }

        const u = N > 1 ? k / (N - 1) : 1;
        const smoothU = 0.5 - 0.5 * Math.cos(u * Math.PI);
        const density = clamp(lerp(sec.d0, sec.d1, smoothU) * albumDensityMul, 0.08, 0.98);
        let targetTension = clamp(lerp(sec.t0, sec.t1, smoothU) * albumTensionMul, 0.04, 0.96);
        if (k === N - 1 && (sec.cadence === 'plagal' || sec.cadence === 'authentic')) {
          targetTension = Math.min(targetTension, lerp(0.24, 0.14, clamp(gravityScale / 1.3)));
        } else if (k === N - 2 && (sec.cadence === 'authentic' || sec.cadence === 'deceptive')) {
          targetTension = Math.max(targetTension, lerp(0.56, 0.76, clamp(gravityScale / 1.3)));
        }
        const intimacy = clamp(lerp(sec.i0, sec.i1, smoothU) + albumIntimacyShift, 0.1, 0.98);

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
        const vlDist = prevChord ? voiceLeadingDist(prevChord, c) : 0;
        const symbol = formatChordSymbol(c);
        const isArrival =
          k === N - 1 && (sec.cadence === 'authentic' || sec.cadence === 'plagal' || sec.cadence === 'deceptive');
        const rubato = k === N - 2 && N >= 4 ? 1.1 : sec.motifOp === 'fade' ? 1.12 : 1.0;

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

/**
 * Seamlessly morphs an already-playing Evening from `curSec` onward when Gravity,
 * Suspension, Chromatic Color, Pace, or Voice Mix changes — NEVER resetting the clock
 * or interrupting the currently sounding chord!
 *
 * Keeps all chords `0..curIdx` and their melody intact, then smoothly re-composes the
 * upcoming chords starting from `curChord` as the voice-leading anchor.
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

  // Keep prefix [0 .. curChord.index] completely untouched so current audio & landscape never snap!
  const keepIdx = curChord.index;
  const keptChords = prev.chords.slice(0, keepIdx + 1).map((c) => ({ ...c }));
  const keptMelody = prev.melody.filter((n) => n.chordIdx <= keepIdx).map((n) => ({ ...n }));

  const gravityScale = clamp(0.32 + opts.gravityBias * 1.28 + (opts.tasteBias?.gravityDelta ?? 0), 0.25, 1.68);
  const gravityPace = lerp(1.16, 0.94, clamp(opts.gravityBias));
  const paceScale = clamp(opts.paceScale ?? 1.0, 0.65, 1.7) * gravityPace;
  const voicingStyle = opts.voicingStyle ?? 'auto';

  // If the user explicitly changed voicing spread, smoothly update the active chord's voicing too!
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

  const stops: JourneyStop[] = prev.stops.map((s) => {
    const spot = blendAtlasAt(s.x, s.y);
    const dna = applyDnaControls(spot.dna, opts);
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
        : composePhraseChords(palette, subSec, prevChord, dna, gravityScale, rnd);

    const newSecChords: ComposedChord[] = [];
    const N = sec.chords;
    const holdPedalRun = !sec.isPivot && dna.pedalBias > 0.65 && sec.motifOp !== 'climax';

    for (let r = 0; r < rawSeq.length; r++) {
      const k = alreadyInSec + r;
      let c: GrammarChord = { ...rawSeq[r] };
      if ((holdPedalRun && k < N - 1 && (k > 0 || c.root === 0)) || (!sec.isPivot && sec.motifOp === 'fade' && k === N - 1)) {
        c = { ...c, bass: 0, bassPc: mod(c.tonic), pedalHeld: true };
      }

      const u = N > 1 ? k / (N - 1) : 1;
      const smoothU = 0.5 - 0.5 * Math.cos(u * Math.PI);
      const density = lerp(sec.d0, sec.d1, smoothU);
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

  // Recompute stop boundaries cleanly from updated sections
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
 * Live Atlas "Glide-to-Morph": when the user drags or taps a new Atlas destination
 * while playing (or holding), keeps all past + active chords intact and smoothly
 * bridges into the new soundworld via a genuine 2-chord Pivot Modulation Bridge!
 */
export function glideEveningToSpot(
  prev: ComposedEvening,
  curSec: number,
  targetX: number,
  targetY: number,
  opts: ComposeOptions,
): ComposedEvening {
  if (!prev.chords.length || curSec <= 0.1) {
    return composeEvening({ ...opts, homeX: targetX, homeY: targetY });
  }
  const curChord = chordAtTime(prev, curSec);
  if (!curChord) return composeEvening({ ...opts, homeX: targetX, homeY: targetY });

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

  const gravityScale = clamp(0.32 + opts.gravityBias * 1.28 + (opts.tasteBias?.gravityDelta ?? 0), 0.25, 1.68);
  const gravityPace = lerp(1.16, 0.94, clamp(opts.gravityBias));
  const paceScale = clamp(opts.paceScale ?? 1.0, 0.65, 1.7) * gravityPace;
  const voicingStyle = opts.voicingStyle ?? 'auto';
  const rnd = mulberry32((opts.seed ^ Math.round(targetX * 131 + targetY * 37)) >>> 0);

  const waypoints = planAtlasWaypoints(targetX, targetY, opts.wanderRadius, opts.seed + 17);
  const allStops: JourneyStop[] = [...keptStops];
  const allSections: FormSection[] = [...keptSections];
  const allChords: ComposedChord[] = [...keptChords];
  const allMelody: ComposedNote[] = [...keptMelody];

  let prevChord: GrammarChord = keptChords[keepIdx];
  let prevVoicing: [number, number, number, number] = keptChords[keepIdx].voicing;
  let prevTonic = curChord.tonic;
  let prevMode: ModeKey = curChord.modeKey;
  let t = pivotStart;

  waypoints.forEach((wp, wi) => {
    const stopIdx = keptStopCount + wi;
    const spot = blendAtlasAt(wp.x, wp.y);
    const dna = applyDnaControls(spot.dna, opts);
    const mix = { ...spot.mix };
    if (opts.voiceOverrides) {
      for (const k of VOICE_KEYS) {
        if (opts.voiceOverrides[k] !== undefined) mix[k] = clamp(opts.voiceOverrides[k]!, 0, 1);
      }
    }

    const stopStart = t;
    const isFinalStop = wi === waypoints.length - 1;
    const needsPivotIn = spot.tonic !== prevTonic || dna.mode !== prevMode;
    const sections = applyCadenceStyle(
      buildFormSections(dna.form, stopIdx, {
        isFinalStop,
        needsPivotIn,
        sleepCoda: false,
      }),
      opts.cadenceStyle,
    );
    const palette = buildPalette(spot.tonic, dna.mode, dna);

    for (const sec of sections) {
      if (sec.breathBefore && spot.breathSec > 0) t += spot.breathSec;
      const secStart = t;
      const rawSeq: GrammarChord[] = sec.isPivot
        ? buildPivotBridge(prevTonic, prevMode, spot.tonic, dna.mode, dna)
        : composePhraseChords(palette, sec, prevChord, dna, gravityScale, rnd);

      const secChords: ComposedChord[] = [];
      const N = rawSeq.length;
      const holdPedalRun = !sec.isPivot && dna.pedalBias > 0.65 && sec.motifOp !== 'climax';

      for (let k = 0; k < N; k++) {
        let c: GrammarChord = { ...rawSeq[k] };
        if ((holdPedalRun && k < N - 1 && (k > 0 || c.root === 0)) || (!sec.isPivot && sec.motifOp === 'fade' && k === N - 1)) {
          c = { ...c, bass: 0, bassPc: mod(c.tonic), pedalHeld: true };
        }
        const u = N > 1 ? k / (N - 1) : 1;
        const smoothU = 0.5 - 0.5 * Math.cos(u * Math.PI);
        const density = lerp(sec.d0, sec.d1, smoothU);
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
      allMelody.push(...composePhraseMelody(secChords, prev.motif, sec, dna.tintinnabuli, dna.hemiola, rnd));
    }

    allStops.push({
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
    ...prev,
    homeX: targetX,
    homeY: targetY,
    stops: allStops,
    sections: allSections,
    chords: allChords,
    melody: allMelody,
    totalSec: t,
    critic,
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
