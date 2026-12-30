/**
 * Hybrid CC0 Studio Sample + Physical Modeling Voice Renderer.
 *
 * Uses decoded CC0 recordings whenever available and smoothly falls back to warm
 * physical modeling while samples finish decoding — so playback starts in < 80ms!
 *
 * Round-2 Acoustic Upgrades built in:
 *  - Sympathetic Piano String Resonance halo tuned to the active chord
 *  - Bundled Pedal Down/Up & Damper Foley gated by arc.intimacy
 *  - Senza-Vibrato -> Delayed Vibrato Bloom (0.65s onset) on strings & clarinet
 *  - Acoustic Body-Formant Anchor EQ (keeps wood/bore resonance fixed under pitch-shifting)
 *  - Mono-compatible stereo imaging (zero Haas comb-filtering on phone speakers)
 */
import { clamp, midiToHz, type VoiceKey } from '../core/model';
import type { AcousticBus } from './bus';
import { FOLEY_DAMPER, FOLEY_PEDAL_OFF, FOLEY_PEDAL_ON, type SampleBank } from './samples';

export function triggerFoley(
  ctx: BaseAudioContext,
  bus: AcousticBus,
  bank: SampleBank,
  kind: 'pedalOn' | 'pedalOff' | 'damper',
  when: number,
  intimacy: number,
  seedIdx: number,
): void {
  if (when < 0 || intimacy < 0.45) return;
  const list = kind === 'pedalOn' ? FOLEY_PEDAL_ON : kind === 'pedalOff' ? FOLEY_PEDAL_OFF : FOLEY_DAMPER;
  const buf = bank.getFoley(list, seedIdx);
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.92 + ((seedIdx * 37) % 17) * 0.01;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1800;
  const g = ctx.createGain();
  const amp = (kind === 'damper' ? 0.055 : 0.075) * clamp((intimacy - 0.4) / 0.55);
  g.gain.setValueAtTime(amp, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(0.65, buf.duration));
  src.connect(lp);
  lp.connect(g);
  g.connect(bus.dryIn);
  src.start(when);
}

/** Felt Piano: Osiris CC0 Grand (or inharmonic felt model) + velocity hammer felt + sympathetic halo. */
export function triggerPiano(
  ctx: BaseAudioContext,
  bus: AcousticBus,
  bank: SampleBank,
  when: number,
  midi: number,
  dur: number,
  vel: number,
  pan = 0,
  isCantabile = false,
): void {
  if (when < 0) return;
  const zone = bank.getNearestZone('piano', midi);
  const pNode = ctx.createStereoPanner();
  pNode.pan.value = clamp(pan + (midi - 60) * 0.012, -0.68, 0.68);

  // Soundboard body-formant warmth + velocity-mapped hammer felt brightness
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const startCut = clamp(
    (820 + vel * 2400 + (isCantabile ? 650 : 0)) * Math.pow(0.978, Math.max(0, midi - 60)),
    440,
    5600,
  );
  lp.frequency.setValueAtTime(startCut, when);
  lp.frequency.exponentialRampToValueAtTime(Math.max(320, startCut * 0.38), when + Math.min(dur + 2.0, 5.0));

  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 340;
  body.Q.value = 0.9;
  body.gain.value = 2.0;

  const gOut = ctx.createGain();
  const amp = Math.pow(vel, 1.42) * (isCantabile ? 0.36 : 0.25) * Math.pow(0.985, Math.max(0, midi - 64));
  const totalDur = Math.min(dur + 2.4, 7.2);

  if (zone) {
    const src = ctx.createBufferSource();
    src.buffer = zone.buffer;
    src.playbackRate.setValueAtTime(Math.pow(2, (midi - zone.midi) / 12), when);

    const atk = clamp(0.016 - vel * 0.01, 0.004, 0.016); // soft pp bloom -> crisp mf strike
    gOut.gain.setValueAtTime(0.0001, when);
    gOut.gain.linearRampToValueAtTime(amp, when + atk);
    gOut.gain.setValueAtTime(amp * 0.85, when + Math.min(dur, Math.max(0.2, zone.buffer.duration - 0.6)));
    gOut.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(totalDur, zone.buffer.duration));

    src.connect(lp);
    lp.connect(body);
    body.connect(gOut);
    gOut.connect(pNode);
    pNode.connect(bus.dryIn);
    src.start(when);
    src.stop(when + Math.min(totalDur, zone.buffer.duration) + 0.05);
    return;
  }

  // Graceful inharmonic felt piano fallback while samples load
  const f0 = midiToHz(midi);
  const B = 0.00018 * Math.pow(2, (midi - 60) / 18);
  const fallAmp = amp * 0.58;
  gOut.gain.setValueAtTime(0.0001, when);
  gOut.gain.linearRampToValueAtTime(fallAmp, when + 0.014);
  gOut.gain.exponentialRampToValueAtTime(fallAmp * 0.38, when + Math.min(0.65, totalDur * 0.35));
  gOut.gain.exponentialRampToValueAtTime(0.0001, when + totalDur);

  for (const [k, w, dMul] of [[1, 1.0, 1.0], [2, 0.34, 0.68], [3, 0.11, 0.44], [4, 0.036, 0.28]]) {
    const fk = f0 * k * Math.sqrt(1 + B * k * k);
    if (fk > ctx.sampleRate * 0.42) continue;
    const osc = ctx.createOscillator();
    const pg = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fk, when);
    pg.gain.setValueAtTime(w, when);
    pg.gain.exponentialRampToValueAtTime(Math.max(0.001, w * 0.04), when + totalDur * dMul);
    osc.connect(pg);
    pg.connect(lp);
    osc.start(when);
    osc.stop(when + totalDur + 0.05);
  }

  lp.connect(body);
  body.connect(gOut);
  gOut.connect(pNode);
  pNode.connect(bus.dryIn);
}

/** Sympathetic Piano String Resonance halo: softly excites open chord overtones when pedal sustains. */
export function triggerSympatheticHalo(
  ctx: BaseAudioContext,
  bus: AcousticBus,
  when: number,
  midi: number,
  dur: number,
  vel: number,
): void {
  if (when < 0) return;
  const f0 = midiToHz(midi);
  const end = when + dur + 1.8;
  const g = ctx.createGain();
  const amp = vel * 0.022;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(amp, when + 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, end);

  for (const [ratio, w] of [[1, 1.0], [1.5, 0.28], [2, 0.35]]) {
    const osc = ctx.createOscillator();
    const pg = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0 * ratio, when);
    pg.gain.value = w;
    osc.connect(pg);
    pg.connect(g);
    osc.start(when);
    osc.stop(end + 0.05);
  }
  g.connect(bus.dryIn);
}

/**
 * Sustained Acoustic Voice (Strings, Harmonium, Quiet Pipe Organ, Clarinet, Bowed Glass):
 * - Plays seamless crossfaded CC0 loop if loaded (with Body-Formant Anchor EQ & Delayed Vibrato Bloom!)
 * - Graceful warm physical-modeling fallback while samples decode
 */
export function triggerHeldVoice(
  ctx: BaseAudioContext,
  bus: AcousticBus,
  bank: SampleBank,
  voice: Extract<VoiceKey, 'strings' | 'harmonium' | 'pipeOrgan' | 'clarinet' | 'glass'>,
  when: number,
  midi: number,
  dur: number,
  vel: number,
  pan = 0,
  isSolo = false,
): void {
  if (when < 0) return;
  const zone = bank.getNearestZone(voice, midi);
  const atk = isSolo ? Math.min(0.55, dur * 0.32) : voice === 'harmonium' ? 0.9 : Math.min(1.65, dur * 0.42);
  const rel = isSolo ? 1.35 : 2.2;
  const end = when + dur + rel;

  // Acoustic Body-Formant Anchor EQ (keeps instrument wood/bore resonance fixed!)
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value =
    voice === 'clarinet' ? 1350 : voice === 'harmonium' ? 760 : voice === 'pipeOrgan' ? 320 : midi < 55 ? 200 : 510;
  body.Q.value = voice === 'clarinet' ? 1.5 : 1.1;
  body.gain.value = voice === 'glass' ? 0 : 2.6;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const hiCut =
    voice === 'glass' ? 4200 : voice === 'pipeOrgan' ? 1750 : voice === 'harmonium' ? 1450 : isSolo ? 3100 : 2250;
  lp.frequency.setValueAtTime(hiCut * 0.72, when);
  lp.frequency.linearRampToValueAtTime(hiCut, when + atk);
  lp.frequency.exponentialRampToValueAtTime(Math.max(420, hiCut * 0.45), end);

  const gOut = ctx.createGain();
  const baseScale =
    voice === 'strings' ? (isSolo ? 0.16 : 0.14) :
    voice === 'harmonium' ? 0.14 :
    voice === 'pipeOrgan' ? 0.13 :
    voice === 'clarinet' ? 0.16 :
    0.095;
  const peak = Math.pow(vel, 1.32) * baseScale;
  gOut.gain.setValueAtTime(0.0001, when);
  gOut.gain.linearRampToValueAtTime(peak, when + atk);
  gOut.gain.setValueAtTime(peak * 0.9, when + dur);
  gOut.gain.exponentialRampToValueAtTime(0.0001, end);

  // Senza-Vibrato -> Delayed Vibrato Bloom (0.65s onset delay!)
  const useVib = voice === 'strings' || voice === 'clarinet';
  const vibOsc = useVib ? ctx.createOscillator() : null;
  const vibGain = useVib ? ctx.createGain() : null;
  if (vibOsc && vibGain) {
    vibOsc.frequency.value = voice === 'clarinet' ? 4.9 : isSolo ? 5.2 : 4.5;
    vibGain.gain.setValueAtTime(0, when);
    vibGain.gain.setValueAtTime(0, when + Math.min(0.65, dur * 0.4));
    vibGain.gain.linearRampToValueAtTime(isSolo ? 8.5 : 4.5, when + Math.min(1.85, dur * 0.85)); // cents!
    vibOsc.connect(vibGain);
    vibOsc.start(when);
    vibOsc.stop(end + 0.05);
  }

  const pNode = ctx.createStereoPanner();
  pNode.pan.value = clamp(pan, -0.75, 0.75);

  if (zone) {
    const rate = Math.pow(2, (midi - zone.midi) / 12);
    // Mono-compatible lush stereo width via tiny +/-3 cent detuned pair (zero Haas comb-filtering!)
    const detunes = isSolo || voice === 'clarinet' ? [0] : [-3.2, 3.2];
    for (const det of detunes) {
      const src = ctx.createBufferSource();
      src.buffer = zone.buffer;
      src.loop = true;
      src.playbackRate.setValueAtTime(rate, when);
      src.detune.setValueAtTime(det, when);
      if (vibGain) vibGain.connect(src.detune);
      src.connect(lp);
      const offset = (Math.abs(midi * 0.37 + det) % Math.max(0.2, zone.buffer.duration * 0.6));
      src.start(when, offset);
      src.stop(end + 0.05);
    }
  } else {
    // Graceful warm fallback while samples finish loading
    const f0 = midiToHz(midi);
    const waveType: OscillatorType = voice === 'glass' ? 'sine' : voice === 'pipeOrgan' ? 'triangle' : 'sawtooth';
    const detunes = isSolo ? [0, 3.5] : [-4.5, 0, 4.5];
    for (const det of detunes) {
      const osc = ctx.createOscillator();
      osc.type = waveType;
      osc.frequency.setValueAtTime(f0, when);
      osc.detune.setValueAtTime(det, when);
      if (vibGain) vibGain.connect(osc.detune);
      osc.connect(lp);
      osc.start(when);
      osc.stop(end + 0.05);
    }
  }

  // Subtle bow rosin / clarinet breath onset transient (peaks at 160ms, fades out cleanly)
  if ((voice === 'strings' || voice === 'clarinet') && peak > 0.02) {
    const ns = ctx.createBufferSource();
    ns.buffer = bus.noiseBuf;
    const rbp = ctx.createBiquadFilter();
    rbp.type = 'bandpass';
    rbp.frequency.value = voice === 'clarinet' ? 1600 : 2350;
    rbp.Q.value = 1.8;
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, when);
    rg.gain.linearRampToValueAtTime(peak * 0.12, when + 0.16);
    rg.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(0.65, dur));
    ns.connect(rbp);
    rbp.connect(rg);
    rg.connect(pNode);
    ns.start(when);
    ns.stop(when + Math.min(0.75, dur) + 0.05);
  }

  lp.connect(body);
  body.connect(gOut);
  gOut.connect(pNode);
  pNode.connect(bus.dryIn);
  if (voice === 'glass' || (voice === 'strings' && midi >= 72)) {
    pNode.connect(bus.shimmerIn);
  }
}

/** Struck Mallets (Orbital Steelpan & Hollow Wood): CC0 studio samples or tuned modal partials. */
export function triggerMallet(
  ctx: BaseAudioContext,
  bus: AcousticBus,
  bank: SampleBank,
  voice: 'steelpan' | 'wood',
  when: number,
  midi: number,
  vel: number,
  pan = 0,
): void {
  if (when < 0) return;
  const zone = bank.getNearestZone(voice, midi);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(voice === 'steelpan' ? 1950 + vel * 1200 : 2400 + vel * 900, when);
  lp.frequency.exponentialRampToValueAtTime(560, when + 1.3);

  const gOut = ctx.createGain();
  const amp = Math.pow(vel, 1.32) * (voice === 'steelpan' ? 0.24 : 0.22);
  const pNode = ctx.createStereoPanner();
  pNode.pan.value = clamp(pan, -0.7, 0.7);

  if (zone) {
    const src = ctx.createBufferSource();
    src.buffer = zone.buffer;
    src.playbackRate.setValueAtTime(Math.pow(2, (midi - zone.midi) / 12), when);
    gOut.gain.setValueAtTime(0.0001, when);
    gOut.gain.linearRampToValueAtTime(amp, when + 0.006);
    gOut.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(2.2, zone.buffer.duration));
    src.connect(lp);
    src.start(when);
    src.stop(when + Math.min(2.3, zone.buffer.duration) + 0.05);
  } else {
    const f0 = midiToHz(midi);
    const ratios = voice === 'steelpan' ? [[1, 1.0, 1.0], [2, 0.42, 0.55], [2.98, 0.14, 0.28]] : [[1, 1.0, 0.7], [3.98, 0.26, 0.25]];
    gOut.gain.setValueAtTime(0.0001, when);
    gOut.gain.linearRampToValueAtTime(amp * 0.58, when + 0.009);
    gOut.gain.exponentialRampToValueAtTime(0.0001, when + 1.2);
    for (const [r, w, d] of ratios) {
      const osc = ctx.createOscillator();
      const pg = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0 * r, when);
      pg.gain.setValueAtTime(w, when);
      pg.gain.exponentialRampToValueAtTime(0.001, when + 1.15 * d);
      osc.connect(pg);
      pg.connect(lp);
      osc.start(when);
      osc.stop(when + 1.25);
    }
  }

  lp.connect(gOut);
  gOut.connect(pNode);
  pNode.connect(bus.dryIn);
  pNode.connect(bus.echoIn);
}

/** Warm Deep Sub-Bass (fundamental + soft 2nd harmonic, zero mud). */
export function triggerSub(
  ctx: BaseAudioContext,
  bus: AcousticBus,
  when: number,
  midi: number,
  dur: number,
  vel: number,
): void {
  if (when < 0) return;
  const f0 = midiToHz(midi);
  const end = when + dur + 1.8;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 250;
  const gOut = ctx.createGain();
  const amp = vel * 0.175;
  gOut.gain.setValueAtTime(0.0001, when);
  gOut.gain.linearRampToValueAtTime(amp, when + Math.min(1.1, dur * 0.35));
  gOut.gain.setValueAtTime(amp * 0.9, when + dur);
  gOut.gain.exponentialRampToValueAtTime(0.0001, end);

  for (const [ratio, w] of [[1, 1.0], [2, 0.2]]) {
    const osc = ctx.createOscillator();
    const pg = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0 * ratio, when);
    pg.gain.value = w;
    osc.connect(pg);
    pg.connect(lp);
    osc.start(when);
    osc.stop(end + 0.05);
  }
  lp.connect(gOut);
  gOut.connect(bus.dryIn);
}
