import { describe, expect, it } from 'vitest';
import { appendNextMovement, chordAtTime, composeEvening, glideEveningToSpot, morphEveningFrom } from './composer';
import { noteName } from './model';
import { encodeWavPCM16 } from './wav';
import { blendAtlasAt, getWorldById, WORLDS } from './worlds';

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
      expect(ev.critic.arcCorr, `${w.id} arc-tension correlation`).toBeGreaterThan(0.32);
      expect(ev.critic.vlAvg, `${w.id} voice-leading parsimony`).toBeLessThan(1.4);
      expect(ev.critic.melStepPct, `${w.id} melodic stepwise smoothness`).toBeGreaterThanOrEqual(68);
    }
  });

  it('gives Low Orbit unhurried contemplative chord durations and smooth density transitions', () => {
    const orbit = getWorldById('low-orbit');
    const ev = composeEvening({
      homeX: orbit.x,
      homeY: orbit.y,
      wanderRadius: 0,
      seed: 3141,
      gravityBias: 0.5,
      modeOverride: 'auto',
    });
    const avgDur = ev.chords.reduce((s, c) => s + c.dur, 0) / ev.chords.length;
    const minDur = Math.min(...ev.chords.map((c) => c.dur));
    expect(avgDur).toBeGreaterThan(8.5);
    expect(minDur).toBeGreaterThan(7.0);
    // Verify no abrupt density cliffs between adjacent chords
    for (let i = 1; i < ev.chords.length; i++) {
      expect(Math.abs(ev.chords[i].density - ev.chords[i - 1].density)).toBeLessThanOrEqual(0.24);
    }
  });

  it('seamlessly morphs future harmonies via morphEveningFrom without altering past or active chords', () => {
    const baseOpts = {
      homeX: 475,
      homeY: 205,
      wanderRadius: 0,
      seed: 1042,
      gravityBias: 0.85,
      modeOverride: 'auto' as const,
    };
    const original = composeEvening(baseOpts);
    const pivotSec = original.chords[4].at + 1.5;
    const morphed = morphEveningFrom(original, pivotSec, {
      ...baseOpts,
      gravityBias: 0.15,
      suspensionBias: 0.85,
      chromaticBias: 0.8,
    });

    // Chords 0..4 must be 100% preserved so live playback & landscape never jump
    for (let i = 0; i <= 4; i++) {
      expect(morphed.chords[i].symbol).toBe(original.chords[i].symbol);
      expect(morphed.chords[i].at).toBeCloseTo(original.chords[i].at, 6);
      expect(morphed.chords[i].voicing).toEqual(original.chords[i].voicing);
    }
    // Upcoming chords should still obey Lower-Interval Limit & stay contiguous
    expect(morphed.critic.lilCompliancePct).toBe(100);
    expect(morphed.chords[5].at).toBeCloseTo(original.chords[4].at + original.chords[4].dur, 5);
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
    const mid = chordAtTime(ev, ev.totalSec * 0.5);
    expect(mid).not.toBeNull();
    expect(mid!.at).toBeLessThanOrEqual(ev.totalSec * 0.5);
  });

  it('interpolates clean HarmonicDNA in the spaces between worlds on the Atlas', () => {
    const mid = blendAtlasAt(340, 220);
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

  it('respects CadenceStyle (open-plagal removes authentic cadences) and VoicingStyle (ethereal lifts register cleanly)', () => {
    const openPlagal = composeEvening({
      homeX: 475,
      homeY: 205,
      wanderRadius: 0,
      seed: 1042,
      gravityBias: 0.65,
      cadenceStyle: 'open-plagal',
      voicingStyle: 'ethereal',
      modeOverride: 'auto',
    });
    expect(openPlagal.sections.some((s) => s.cadence === 'authentic')).toBe(false);
    expect(openPlagal.critic.lilCompliancePct).toBe(100);

    const closeWarm = composeEvening({
      homeX: 475,
      homeY: 205,
      wanderRadius: 0,
      seed: 1042,
      gravityBias: 0.65,
      cadenceStyle: 'classical',
      voicingStyle: 'close',
      modeOverride: 'auto',
    });
    const avgTopEth = openPlagal.chords.reduce((s, c) => s + c.voicing[3], 0) / openPlagal.chords.length;
    const avgTopClose = closeWarm.chords.reduce((s, c) => s + c.voicing[3], 0) / closeWarm.chords.length;
    expect(avgTopEth).toBeGreaterThan(avgTopClose + 5);
    expect(closeWarm.critic.lilCompliancePct).toBe(100);
  });

  it('generates lower-register chamber call-and-response counter-melody alongside smooth lead melody', () => {
    const ev = composeEvening({
      homeX: 475,
      homeY: 205,
      wanderRadius: 0,
      seed: 1042,
      gravityBias: 0.66,
      modeOverride: 'auto',
    });
    const leads = ev.melody.filter((n) => n.role !== 'answer');
    const answers = ev.melody.filter((n) => n.role === 'answer');
    expect(leads.length).toBeGreaterThan(10);
    expect(answers.length).toBeGreaterThan(4);
    // Answering counter-melody stays warmly in cello/tenor range below lead soprano
    expect(answers.every((n) => n.midi >= 48 && n.midi <= 67)).toBe(true);
    expect(ev.critic.melStepPct).toBeGreaterThanOrEqual(68);
  });

  it('glides seamlessly across the Atlas via glideEveningToSpot using a real Pivot Bridge without resetting past chords', () => {
    const felt = getWorldById('midnight-felt');
    const orbit = getWorldById('low-orbit');
    const opts = {
      homeX: felt.x,
      homeY: felt.y,
      wanderRadius: 0.35,
      seed: 1042,
      gravityBias: 0.6,
      modeOverride: 'auto' as const,
    };
    const orig = composeEvening(opts);
    const liveSec = orig.chords[3].at + 2.0;
    const glided = glideEveningToSpot(orig, liveSec, orbit.x, orbit.y, opts);

    // Chords 0..3 remain 100% preserved
    for (let i = 0; i <= 3; i++) {
      expect(glided.chords[i].symbol).toBe(orig.chords[i].symbol);
      expect(glided.chords[i].at).toBeCloseTo(orig.chords[i].at, 6);
    }
    // Chord 4 must be a genuine Pivot Modulation Bridge heading into Low Orbit (F# Aeolian)
    expect(glided.chords[4].isPivot).toBe(true);
    expect(glided.chords[4].at).toBeCloseTo(orig.chords[3].at + orig.chords[3].dur, 5);
    expect(glided.critic.lilCompliancePct).toBe(100);
  });

  it('achieves >= 88% unique 4-chord stretches over 20+ minutes at a single Atlas spot via endless movement evolution', () => {
    for (const worldId of ['midnight-felt', 'cathedral-vespers', 'low-orbit', 'stillwater-haze']) {
      const w = getWorldById(worldId);
      const opts = {
        homeX: w.x,
        homeY: w.y,
        wanderRadius: 0,
        seed: 2026 + w.tonic * 13,
        gravityBias: 0.65,
        modeOverride: 'auto' as const,
      };
      let ev = composeEvening(opts);
      while (ev.totalSec < 1260) {
        ev = appendNextMovement(ev, opts);
      }
      expect(ev.totalSec, `${worldId} duration`).toBeGreaterThanOrEqual(1200);
      expect(ev.critic.unique4GramPct, `${worldId} 20-min 4-gram novelty`).toBeGreaterThanOrEqual(88);
      expect(ev.critic.lilCompliancePct, `${worldId} LIL`).toBe(100);
      expect(ev.critic.melStepPct, `${worldId} stepwise melody`).toBeGreaterThanOrEqual(72);

      // Every applied secondary dominant must strictly resolve to its target root!
      for (let i = 0; i < ev.chords.length - 1; i++) {
        const cur = ev.chords[i];
        const nxt = ev.chords[i + 1];
        if (cur.resolvesToRoots) {
          expect(cur.resolvesToRoots.includes(nxt.root), `${worldId} ${cur.roman} -> ${nxt.roman}`).toBe(true);
        }
      }
    }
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
