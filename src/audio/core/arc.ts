/**
 * C1-Continuous 3D Emotional Arc (Density x Tension x Intimacy) & 5 Macro-Form Archetypes.
 *
 * Key v2 improvements:
 *  - Section endpoints connect continuously (zero sudden sawtooth cliffs between A -> A' -> B -> A''!)
 *  - Ambient forms (`ostinato`, `arch`, `period`) unfold gradually over long contemplative spans
 *  - Decouples orchestration fullness (`density`) from harmonic pull (`tension`) and
 *    acoustic proximity (`intimacy`), plus an Adaptive Musical Coda for Sleep Timer endings.
 */
import type { FormArchetype, FormSection } from './model';

type SectionSpec = Omit<FormSection, 'start' | 'end' | 'stopIndex'>;

export function buildFormSections(
  form: FormArchetype,
  stopIndex: number,
  opts: { isFinalStop: boolean; needsPivotIn: boolean; sleepCoda?: boolean },
): FormSection[] {
  let specs: SectionSpec[];

  if (opts.sleepCoda) {
    // Adaptive Musical Coda: gently strips layers, lowers tension, resolves via plagal cadence
    specs = [
      { key: 'settle', label: 'Settling', chords: 3, cadence: 'half', d0: 0.46, d1: 0.28, t0: 0.36, t1: 0.20, i0: 0.72, i1: 0.84, motifOp: 'callback' },
      { key: 'coda', label: 'Stillness', chords: 3, cadence: 'plagal', d0: 0.26, d1: 0.10, t0: 0.18, t1: 0.04, i0: 0.86, i1: 0.96, motifOp: 'fade', breathBefore: true },
    ];
  } else if (form === 'aaba') {
    // Intimate piano / lyrical form: smooth continuous handoffs across every section boundary!
    specs = [
      { key: 'intro', label: 'Intro', chords: 2, cadence: 'open', d0: 0.22, d1: 0.34, t0: 0.10, t1: 0.20, i0: 0.88, i1: 0.82, motifOp: 'hint' },
      { key: 'A', label: 'A', chords: 4, cadence: 'half', d0: 0.34, d1: 0.54, t0: 0.20, t1: 0.50, i0: 0.82, i1: 0.70, motifOp: 'state' },
      // Asymmetric 5-chord deceptive extension builds seamlessly from A's ending!
      { key: 'A2', label: 'A′', chords: 5, cadence: 'deceptive', d0: 0.54, d1: 0.76, t0: 0.46, t1: 0.74, i0: 0.70, i1: 0.54, motifOp: 'sequence' },
      // B crests smoothly and begins settling toward its authentic arrival
      { key: 'B', label: 'B', chords: 4, cadence: 'authentic', d0: 0.76, d1: 0.68, t0: 0.74, t1: 0.86, i0: 0.54, i1: 0.56, motifOp: 'climax' },
      { key: 'A3', label: 'A″', chords: 4, cadence: 'plagal', d0: 0.58, d1: 0.28, t0: 0.44, t1: 0.14, i0: 0.64, i1: 0.88, motifOp: 'callback', breathBefore: true },
      ...(opts.isFinalStop
        ? [{ key: 'coda', label: 'Coda', chords: 2, cadence: 'plagal' as const, d0: 0.26, d1: 0.12, t0: 0.14, t1: 0.04, i0: 0.88, i1: 0.96, motifOp: 'fade' as const }]
        : []),
    ];
  } else if (form === 'arch') {
    // Palindromic cathedral arch: slow gradual ascent -> luminous crest -> unhurried mirror descent
    specs = [
      { key: 'intro', label: 'Still', chords: 2, cadence: 'open', d0: 0.18, d1: 0.30, t0: 0.10, t1: 0.20, i0: 0.52, i1: 0.50, motifOp: 'hint' },
      { key: 'A', label: 'Gather', chords: 4, cadence: 'half', d0: 0.30, d1: 0.54, t0: 0.20, t1: 0.48, i0: 0.50, i1: 0.46, motifOp: 'state' },
      { key: 'B', label: 'Ascent', chords: 4, cadence: 'deceptive', d0: 0.54, d1: 0.82, t0: 0.48, t1: 0.78, i0: 0.46, i1: 0.36, motifOp: 'sequence' },
      { key: 'climax', label: 'Crest', chords: 4, cadence: 'authentic', d0: 0.84, d1: 0.66, t0: 0.80, t1: 0.52, i0: 0.34, i1: 0.48, motifOp: 'climax' },
      { key: 'A3', label: 'Recede', chords: 4, cadence: 'plagal', d0: 0.62, d1: 0.26, t0: 0.46, t1: 0.12, i0: 0.52, i1: 0.82, motifOp: 'callback', breathBefore: true },
      ...(opts.isFinalStop
        ? [{ key: 'coda', label: 'After', chords: 2, cadence: 'plagal' as const, d0: 0.24, d1: 0.10, t0: 0.12, t1: 0.04, i0: 0.82, i1: 0.90, motifOp: 'fade' as const }]
        : []),
    ];
  } else if (form === 'ostinato') {
    // Low Orbit & Cavern Vault: hypnotic, gradual, low-slope orbital breathing — NEVER abrupt!
    specs = [
      { key: 'intro', label: 'Pulse', chords: 2, cadence: 'open', d0: 0.26, d1: 0.36, t0: 0.12, t1: 0.20, i0: 0.66, i1: 0.62, motifOp: 'hint' },
      { key: 'A', label: 'Orbit I', chords: 4, cadence: 'half', d0: 0.36, d1: 0.52, t0: 0.20, t1: 0.42, i0: 0.62, i1: 0.54, motifOp: 'state' },
      { key: 'A2', label: 'Veil', chords: 4, cadence: 'deceptive', d0: 0.52, d1: 0.70, t0: 0.42, t1: 0.62, i0: 0.54, i1: 0.44, motifOp: 'sequence' },
      { key: 'B', label: 'Apogee', chords: 4, cadence: 'authentic', d0: 0.70, d1: 0.62, t0: 0.62, t1: 0.74, i0: 0.44, i1: 0.48, motifOp: 'climax' },
      { key: 'A3', label: 'Drift', chords: 4, cadence: 'plagal', d0: 0.56, d1: 0.26, t0: 0.44, t1: 0.14, i0: 0.54, i1: 0.78, motifOp: 'callback', breathBefore: true },
      ...(opts.isFinalStop
        ? [{ key: 'coda', label: 'Hush', chords: 2, cadence: 'open' as const, d0: 0.24, d1: 0.12, t0: 0.14, t1: 0.05, i0: 0.78, i1: 0.88, motifOp: 'fade' as const }]
        : []),
    ];
  } else if (form === 'sentence') {
    specs = [
      { key: 'A', label: 'Idea', chords: 2, cadence: 'open', d0: 0.28, d1: 0.42, t0: 0.12, t1: 0.26, i0: 0.82, i1: 0.76, motifOp: 'state' },
      { key: 'A2', label: 'Echo', chords: 2, cadence: 'half', d0: 0.42, d1: 0.58, t0: 0.26, t1: 0.48, i0: 0.76, i1: 0.66, motifOp: 'sequence' },
      { key: 'B', label: 'Continue', chords: 5, cadence: 'deceptive', d0: 0.58, d1: 0.82, t0: 0.48, t1: 0.78, i0: 0.66, i1: 0.46, motifOp: 'climax' },
      { key: 'A3', label: 'Resolve', chords: 4, cadence: 'authentic', d0: 0.78, d1: 0.36, t0: 0.66, t1: 0.14, i0: 0.50, i1: 0.82, motifOp: 'callback', breathBefore: true },
      ...(opts.isFinalStop
        ? [{ key: 'coda', label: 'Glow', chords: 2, cadence: 'plagal' as const, d0: 0.32, d1: 0.14, t0: 0.14, t1: 0.04, i0: 0.84, i1: 0.94, motifOp: 'fade' as const }]
        : []),
    ];
  } else {
    // 'period': Question -> Answer -> Expansion -> Stillness (continuous wave)
    specs = [
      { key: 'A', label: 'Question', chords: 4, cadence: 'half', d0: 0.24, d1: 0.46, t0: 0.14, t1: 0.48, i0: 0.64, i1: 0.56, motifOp: 'state' },
      { key: 'A2', label: 'Answer', chords: 4, cadence: 'plagal', d0: 0.46, d1: 0.38, t0: 0.44, t1: 0.22, i0: 0.56, i1: 0.64, motifOp: 'sequence' },
      { key: 'B', label: 'Expand', chords: 5, cadence: 'deceptive', d0: 0.42, d1: 0.80, t0: 0.28, t1: 0.78, i0: 0.60, i1: 0.40, motifOp: 'climax' },
      { key: 'A3', label: 'Settle', chords: 4, cadence: 'plagal', d0: 0.72, d1: 0.24, t0: 0.56, t1: 0.10, i0: 0.48, i1: 0.82, motifOp: 'callback', breathBefore: true },
    ];
  }

  if (opts.needsPivotIn && !opts.sleepCoda) {
    specs = [
      { key: `pivot-${stopIndex}`, label: 'Pivot', chords: 2, cadence: 'open', d0: 0.34, d1: 0.42, t0: 0.34, t1: 0.46, i0: 0.62, i1: 0.58, motifOp: 'bridge', isPivot: true },
      ...specs.slice(1),
    ];
  }

  return specs.map((s) => ({
    ...s,
    key: `${stopIndex}-${s.key}`,
    start: 0,
    end: 0,
    stopIndex,
  }));
}
