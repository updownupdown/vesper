import { describe, expect, it } from 'vitest';
import { chordAtTime, composeEvening } from './composer';
import { noteName } from './model';
import { encodeWavPCM16 } from './wav';
import { blendAtlasAt, WORLDS } from './worlds';

describe('Vesper music theory & generative composition core', () => {
  it('uses textbook-accurate enharmonic spelling per mode', () => {
    // D Dorian (tonic=2) must spell B♭ (10), never A♯
    expect(noteName(10, 2, 'dorian')).toBe('B♭');
    // F# Aeolian (tonic=6) must spell F♯ (6) and C♯ (1)
    expect(noteName(6, 6, 'aeolian')).toBe('F♯');
    expect(noteName(1, 6, 'aeolian')).toBe('C♯');
    // A Aeolian (tonic=9) must spell B♭ (10)
    expect(noteName(10, 9, 'aeolian')).toBe('B♭');
  });

  it('is 100% deterministic for identical seeds and varies across seeds', () => {
    const a = composeEvening({ homeX: 475, homeY: 205, wanderRadius: 0, seed: 1042, gravityBias: 0.65, modeOverride: 'auto' });
    const b = composeEvening({ homeX: 475, homeY: 205, wanderRadius: 0, seed: 1042, gravityBias: 0.65, modeOverride: 'auto' });
    const c = composeEvening({ homeX: 475, homeY: 205, wanderRadius: 0, seed: 9999, gravityBias: 0.65, modeOverride: 'auto' });
    expect(a.chords.map((x) => x.symbol)).toEqual(b.chords.map((x) => x.symbol));
    expect(a.chords.map((x) => x.symbol)).not.toEqual(c.chords.map((x) => x.symbol));
  });

  it('produces strong compositional critic scores across all 8 Anchor Soundworlds', () => {
    for (const w of WORLDS) {
      const ev = composeEvening({
        homeX: w.x,
        homeY: w.y,
        wanderRadius: 0,
        seed: 2026 + w.tonic * 17,
        gravityBias: 0.65,
        modeOverride: 'auto',
      });
      expect(ev.chords.length, w.id).toBeGreaterThanOrEqual(15);
      expect(ev.critic.cadRate, `${w.id} cadence rate`).toBe(100);
      expect(ev.critic.lilCompliancePct, `${w.id} Lower-Interval Limit`).toBe(100);
      expect(ev.critic.arcCorr, `${w.id} arc-tension correlation`).toBeGreaterThan(0.35);
      expect(ev.critic.vlAvg, `${w.id} voice-leading parsimony`).toBeLessThan(1.4);
      expect(ev.critic.melStepPct, `${w.id} melodic stepwise smoothness`).toBeGreaterThanOrEqual(68);
    }
  });

  it('generates genuine 2-chord Pivot Modulation Bridges on multi-stop Evening Journeys', () => {
    const ev = composeEvening({
      homeX: 475,
      homeY: 205,
      wanderRadius: 0.85,
      seed: 4411,
      gravityBias: 0.7,
      modeOverride: 'auto',
    });
    expect(ev.stops.length).toBeGreaterThanOrEqual(3);
    expect(ev.critic.pivotCount).toBeGreaterThanOrEqual(2);
    expect(ev.critic.lilCompliancePct).toBe(100);
    // Binary search lookup works seamlessly
    const mid = chordAtTime(ev, ev.totalSec * 0.5);
    expect(mid).not.toBeNull();
    expect(mid!.at).toBeLessThanOrEqual(ev.totalSec * 0.5);
  });

  it('interpolates clean HarmonicDNA in the spaces between worlds on the Atlas', () => {
    const mid = blendAtlasAt(340, 220); // halfway between Cathedral Vespers and Midnight Felt
    expect(mid.weights.length).toBeGreaterThanOrEqual(2);
    expect(mid.weights.reduce((s, x) => s + x.w, 0)).toBeCloseTo(1, 5);
    expect(mid.dna.gravity).toBeGreaterThan(0.5);
  });

  it('composes a gentle Adaptive Musical Coda ending on tonic when sleepCoda is enabled', () => {
    const coda = composeEvening({
      homeX: 475,
      homeY: 205,
      wanderRadius: 0,
      seed: 777,
      gravityBias: 0.6,
      modeOverride: 'auto',
      sleepCoda: true,
    });
    expect(coda.isSleepCoda).toBe(true);
    expect(coda.chords.length).toBe(6);
    const last = coda.chords[coda.chords.length - 1];
    expect(last.density).toBeLessThanOrEqual(0.15);
    expect(last.fn).toBe('T');
  });

  it('encodes valid PCM16 stereo WAV headers and samples', () => {
    const l = new Float32Array([0, 0.5, -0.5, 1.2]);
    const r = new Float32Array([0, -0.5, 0.5, -1.2]);
    const wav = encodeWavPCM16(l, r, 44100);
    expect(wav.byteLength).toBe(44 + 4 * 4);
    const view = new DataView(wav);
    expect(String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3))).toBe('RIFF');
    expect(view.getInt16(44 + 12, true)).toBe(32767);
    expect(view.getInt16(44 + 14, true)).toBe(-32768);
  });
});
