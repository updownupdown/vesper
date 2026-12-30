/**
 * Automated Symbolic Compositional Critic.
 *
 * Evaluates every composed evening on objective music-theory metrics so compositional
 * quality can be unit-tested in CI and inspected transparently by the listener.
 */
import type { ComposedChord, ComposedNote, CriticReport, FormSection } from './model';

export function evaluateEvening(
  chords: ComposedChord[],
  melody: ComposedNote[],
  sections: FormSection[],
): CriticReport {
  let vlSum = 0;
  let vlN = 0;
  for (let i = 1; i < chords.length; i++) {
    vlSum += chords[i].vlDist;
    vlN++;
  }
  const vlAvg = vlN ? vlSum / vlN : 0;

  // Pearson correlation r(targetTension, actualTension)
  const xs = chords.map((c) => c.targetTension);
  const ys = chords.map((c) => c.tension);
  const n = Math.max(1, xs.length);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  const arcCorr = dx > 1e-6 && dy > 1e-6 ? num / Math.sqrt(dx * dy) : 0;

  // Cadence fulfillment rate
  const plannedCad = sections.filter((s) => s.cadence !== 'open').length;
  const fulfilledCad = chords.filter((c) => c.cadence && c.cadence !== 'open').length;
  const cadRate = plannedCad ? Math.min(100, Math.round((fulfilledCad / plannedCad) * 100)) : 100;

  // Melodic stepwise smoothness along the lead voice (% of intervals <= 3 semitones)
  const leadMel = melody.filter((m) => m.role !== 'answer');
  let stepOk = 0;
  for (let i = 1; i < leadMel.length; i++) {
    if (Math.abs(leadMel[i].midi - leadMel[i - 1].midi) <= 3) stepOk++;
  }
  const melStepPct = leadMel.length > 1 ? Math.round((stepOk / (leadMel.length - 1)) * 100) : 100;

  // Lower-Interval Limit compliance (no low 3rds/muddy clusters below E2=40)
  let lilOk = 0;
  for (const c of chords) {
    const [bass, tenor] = c.voicing;
    const ok = bass >= 40 ? tenor - bass >= 7 : tenor - bass >= 12;
    if (ok) lilOk++;
  }
  const lilCompliancePct = chords.length ? Math.round((lilOk / chords.length) * 100) : 100;

  // 4-chord harmonic novelty (% of unique 4-chord stretches across the evening)
  const fourGrams = new Set<string>();
  const total4 = Math.max(0, chords.length - 3);
  for (let i = 0; i < total4; i++) {
    const sig = `${chords[i].symbol}|${chords[i + 1].symbol}|${chords[i + 2].symbol}|${chords[i + 3].symbol}`;
    fourGrams.add(sig);
  }
  const unique4GramPct = total4 > 0 ? Math.round((fourGrams.size / total4) * 100) : 100;

  const suspCount = chords.filter((c) => c.suspension !== null).length;
  const mediantCount = chords.filter((c) => c.isMediant).length;
  const pivotCount = chords.filter((c) => c.isPivot).length;

  return {
    vlAvg,
    arcCorr,
    cadRate,
    melStepPct,
    lilCompliancePct,
    unique4GramPct,
    suspCount,
    mediantCount,
    pivotCount,
  };
}
