/**
 * Hybrid CC0 Studio Sample + Physical Modeling Voice Renderer (v2 Organic Acoustics).
 *
 * Acoustic realism upgrades:
 *  - Organic Felt Piano: Osiris CC0 Grand (18 zones) + velocity-mapped hammer felt darkness,
 *    natural upper-partial string decay, close-mic wooden hammer thump scaled by intimacy,
 *    dual-mode soundboard cabinet EQ (155 Hz + 360 Hz, gentle -1.8 dB 2.7 kHz taming),
 *    micro-organic unison string detune, pedal foley & sympathetic string resonance halo.
 *  - Chamber Strings: 12 dense CC0 cello/viola/violin zones + true messa di voce bow swell
 *    (p -> mp -> p), bow-rosin onset texture, delayed vibrato bloom (0.68s), wood-body EQ.
 *  - Orbital Steelpan: rubber-mallet lowpass sweep + 3.1 kHz metallic-ping tame + chamber body.
 *  - Bellows Harmonium, Quiet Pipe Organ, Tape Clarinet, Bowed Glass, Hollow Wood, Deep Sub.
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
  if (when < 0 || intimacy < 0.38) return;
  const list = kind === 'pedalOn' ? FOLEY_PEDAL_ON : kind === 'pedalOff' ? FOLEY_PEDAL_OFF : FOLEY_DAMPER;
  const buf = bank.getFoley(list, seedIdx);
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.9 + ((seedIdx * 37) % 19) * 0.01;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = kind === 'damper' ? 1450 : 1250;
  const g = ctx.createGain();
  const amp = (kind === 'damper' ? 0.048 : 0.068) * clamp((intimacy - 0.35) / 0.6);
  g.gain.setValueAtTime(amp, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(0.65, buf.duration));
  src.connect(lp);
  lp.connect(g);
  g.connect(bus.dryIn);
  src.start(when);
}

/** Organic Studio Felt Piano: Osiris CC0 Grand + velocity hammer felt + soundboard cabinet + felt thump. */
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
  intimacy = 0.75,
): void {
  if (when < 0) return;
  const zone = bank.getNearestZone('piano', midi);
  const pNode = ctx.createStereoPanner();
  // Realistic player-perspective stereo image (bass subtly left, treble subtly right)
  pNode.pan.value = clamp(pan * 0.55 + (midi - 60) * 0.014, -0.62, 0.62);

  // Velocity-mapped felt hammer darkness + realistic upper-partial exponential decay
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.58;
  const feltDark = 1.0 - clamp(intimacy - 0.45, 0, 0.55) * 0.36; // Closer felt = warmer muffled wool!
  const startCut = clamp(
    (680 + Math.pow(vel, 1.15) * 2650 + (isCantabile ? 720 : 0)) *
      feltDark *
      Math.pow(0.982, Math.max(0, midi - 60)),
    420,
    5400,
  );
  const tailCut = Math.max(290, startCut * 0.34);
  lp.frequency.setValueAtTime(startCut, when);
  lp.frequency.exponentialRampToValueAtTime(tailCut, when + Math.min(dur + 2.4, 5.8));

  // Dual-mode upright/grand soundboard warmth + gentle 2.7 kHz plastic-harshness tame
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = midi < 50 ? 155 : 340;
  body.Q.value = 0.85;
  body.gain.value = midi < 50 ? 2.5 : 2.1;

  const velvet = ctx.createBiquadFilter();
  velvet.type = 'peaking';
  velvet.frequency.value = 2650;
  velvet.Q.value = 1.1;
  velvet.gain.value = -1.9 * feltDark;

  const gOut = ctx.createGain();
  const amp = Math.pow(vel, 1.46) * (isCantabile ? 0.38 : 0.255) * Math.pow(0.986, Math.max(0, midi - 64));
  const totalDur = Math.min(dur + 2.8, 7.4);

  // Subtle close-mic wooden felt-hammer keybed thump (tactile Nils Frahm / Joep Beving realism!)
  if (intimacy > 0.5 && amp > 0.03) {
    const thump = ctx.createBufferSource();
    thump.buffer = bus.noiseBuf;
    const tbp = ctx.createBiquadFilter();
    tbp.type = 'bandpass';
    tbp.frequency.value = clamp(150 + (midi - 36) * 2.4, 130, 290);
    tbp.Q.value = 1.6;
    const tg = ctx.createGain();
    const thAmp = amp * 0.16 * clamp((intimacy - 0.45) / 0.5);
    tg.gain.setValueAtTime(0.0001, when);
    tg.gain.linearRampToValueAtTime(thAmp, when + 0.007);
    tg.gain.exponentialRampToValueAtTime(0.0001, when + 0.048);
    thump.connect(tbp);
    tbp.connect(tg);
    tg.connect(pNode);
    thump.start(when, ((midi * 0.13) % 0.9));
    thump.stop(when + 0.06);
  }

  if (zone) {
    const src = ctx.createBufferSource();
    src.buffer = zone.buffer;
    // Tiny organic acoustic unison micro-detune (+-1.6 cents) so chords breathe warmly
    const microDetune = ((((midi * 73 + Math.round(when * 17)) % 19) - 9) / 9) * 1.6;
    src.playbackRate.setValueAtTime(Math.pow(2, (midi - zone.midi) / 12), when);
    src.detune.setValueAtTime(microDetune, when);

    const atk = clamp(0.022 - vel * 0.015, 0.005, 0.022);
    const playEnd = Math.min(totalDur, zone.buffer.duration);
    const holdUntil = Math.min(dur * 0.92, Math.max(0.25, playEnd - 0.85));

    gOut.gain.setValueAtTime(0.0001, when);
    gOut.gain.linearRampToValueAtTime(amp, when + atk);
    // Smooth natural decay (no abrupt step jump!)
    gOut.gain.setTargetAtTime(amp * 0.58, when + atk, Math.max(0.45, holdUntil * 0.55));
    gOut.gain.setValueAtTime(amp * 0.44, when + holdUntil);
    gOut.gain.exponentialRampToValueAtTime(0.0001, when + playEnd);

    src.connect(lp);
    lp.connect(body);
    body.connect(velvet);
    velvet.connect(gOut);
    gOut.connect(pNode);
    pNode.connect(bus.dryIn);
    src.start(when);
    src.stop(when + playEnd + 0.05);
    return;
  }

  // Graceful inharmonic felt piano fallback while samples finish loading
  const f0 = midiToHz(midi);
  const B = 0.00019 * Math.pow(2, (midi - 60) / 18);
  const fallAmp = amp * 0.58;
  gOut.gain.setValueAtTime(0.0001, when);
  gOut.gain.linearRampToValueAtTime(fallAmp, when + 0.016);
  gOut.gain.exponentialRampToValueAtTime(fallAmp * 0.36, when + Math.min(0.75, totalDur * 0.35));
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
  body.connect(velvet);
  velvet.connect(gOut);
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
  const end = when + dur + 2.2;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1150;
  const g = ctx.createGain();
  const amp = vel * 0.024;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(amp, when + 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, end);

  for (const [ratio, w] of [[1, 1.0], [1.5, 0.26], [2, 0.34], [3, 0.10]]) {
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
  lp.connect(g);
  g.connect(bus.dryIn);
}

/**
 * Sustained Acoustic Voice (Chamber Strings, Harmonium, Quiet Pipe Organ, Clarinet, Bowed Glass):
 * - Dense CC0 seamless crossfaded loops (<= +-3 st pitch shift!)
 * - Messa di voce expressive swell (bloom -> breathe -> gently taper)
 * - Body-Formant Anchor EQ + Delayed Vibrato Bloom (0.68s onset) + bow/breath onset air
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
  const atk = isSolo
    ? Math.min(0.68, dur * 0.32)
    : voice === 'harmonium'
      ? Math.min(1.15, dur * 0.34)
      : Math.min(2.1, dur * 0.42);
  const rel = isSolo ? 1.55 : 2.65;
  const end = when + dur + rel;

  // Acoustic Body-Formant Anchor EQ (keeps cello/viola/violin/clarinet wood resonance fixed!)
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value =
    voice === 'clarinet'
      ? 1320
      : voice === 'harmonium'
        ? 720
        : voice === 'pipeOrgan'
          ? 310
          : midi < 52
            ? 195
            : midi < 66
              ? 460
              : 620;
  body.Q.value = voice === 'clarinet' ? 1.45 : 1.05;
  body.gain.value = voice === 'glass' ? 0 : 2.7;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.62;
  const hiCut =
    voice === 'glass'
      ? 4000
      : voice === 'pipeOrgan'
        ? 1650
        : voice === 'harmonium'
          ? 1420
          : voice === 'clarinet'
            ? 2550
            : isSolo
              ? 2950
              : 2150;
  lp.frequency.setValueAtTime(hiCut * 0.62, when);
  lp.frequency.linearRampToValueAtTime(hiCut, when + atk);
  lp.frequency.linearRampToValueAtTime(hiCut * 0.82, when + dur);
  lp.frequency.exponentialRampToValueAtTime(Math.max(380, hiCut * 0.42), end);

  const gOut = ctx.createGain();
  const baseScale =
    voice === 'strings'
      ? isSolo
        ? 0.165
        : 0.135
      : voice === 'harmonium'
        ? 0.135
        : voice === 'pipeOrgan'
          ? 0.125
          : voice === 'clarinet'
            ? 0.16
            : 0.09;
  const peak = Math.pow(vel, 1.32) * baseScale;
  // Messa di voce expressive contour: swell to peak, breathe gently through sustain, taper smoothly
  const crestAt = when + Math.min(dur * 0.68, atk + dur * 0.22);
  gOut.gain.setValueAtTime(0.0001, when);
  gOut.gain.linearRampToValueAtTime(peak * 0.88, when + atk);
  gOut.gain.linearRampToValueAtTime(peak, crestAt);
  gOut.gain.linearRampToValueAtTime(peak * 0.76, when + dur);
  gOut.gain.exponentialRampToValueAtTime(0.0001, end);

  // Senza-Vibrato -> Delayed Vibrato Bloom (0.68s onset delay!)
  const useVib = voice === 'strings' || voice === 'clarinet';
  const vibOsc = useVib ? ctx.createOscillator() : null;
  const vibGain = useVib ? ctx.createGain() : null;
  if (vibOsc && vibGain) {
    vibOsc.frequency.value = voice === 'clarinet' ? 4.8 : isSolo ? 5.1 : 4.35 + ((midi % 5) * 0.12);
    vibGain.gain.setValueAtTime(0, when);
    vibGain.gain.setValueAtTime(0, when + Math.min(0.68, dur * 0.36));
    vibGain.gain.linearRampToValueAtTime(isSolo ? 8.0 : 4.2, when + Math.min(2.1, dur * 0.82));
    vibOsc.connect(vibGain);
    vibOsc.start(when);
    vibOsc.stop(end + 0.05);
  }

  const pNode = ctx.createStereoPanner();
  pNode.pan.value = clamp(pan, -0.72, 0.72);

  if (zone) {
    const rate = Math.pow(2, (midi - zone.midi) / 12);
    // Chamber seating micro-chorus (zero Haas comb-filtering, mono-compatible)
    const detunes = isSolo || voice === 'clarinet' ? [0] : [-3.4, 3.4];
    for (const det of detunes) {
      const src = ctx.createBufferSource();
      src.buffer = zone.buffer;
      src.loop = true;
      src.playbackRate.setValueAtTime(rate, when);
      src.detune.setValueAtTime(det, when);
      if (vibGain) vibGain.connect(src.detune);
      src.connect(lp);
      const offset = Math.abs(midi * 0.41 + det) % Math.max(0.2, zone.buffer.duration * 0.6);
      src.start(when, offset);
      src.stop(end + 0.05);
    }
  } else {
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

  // Subtle bow rosin / clarinet breath / harmonium bellows air onset
  if ((voice === 'strings' || voice === 'clarinet' || voice === 'harmonium') && peak > 0.018) {
    const ns = ctx.createBufferSource();
    ns.buffer = bus.noiseBuf;
    const rbp = ctx.createBiquadFilter();
    rbp.type = 'bandpass';
    rbp.frequency.value = voice === 'clarinet' ? 1550 : voice === 'harmonium' ? 680 : 2150;
    rbp.Q.value = 1.9;
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, when);
    rg.gain.linearRampToValueAtTime(peak * (voice === 'harmonium' ? 0.08 : 0.11), when + 0.18);
    rg.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(0.75, dur));
    ns.connect(rbp);
    rbp.connect(rg);
    rg.connect(pNode);
    ns.start(when, (midi * 0.17) % 0.8);
    ns.stop(when + Math.min(0.85, dur) + 0.05);
  }

  lp.connect(body);
  body.connect(gOut);
  gOut.connect(pNode);
  pNode.connect(bus.dryIn);
  if (voice === 'glass' || (voice === 'strings' && midi >= 72)) {
    pNode.connect(bus.shimmerIn);
  }
}

/** Struck Mallets (Orbital Rubber-Mallet Steelpan & Warm Rosewood): sculpted for zero tinny harshness. */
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
  lp.Q.value = 0.6;
  const cut0 = voice === 'steelpan' ? 1480 + vel * 920 : 2150 + vel * 850;
  lp.frequency.setValueAtTime(cut0, when);
  lp.frequency.exponentialRampToValueAtTime(voice === 'steelpan' ? 460 : 540, when + 1.25);

  // Tame harsh metallic ping at 3.1 kHz on steelpan & boost warm resonant pan body at 420 Hz
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = voice === 'steelpan' ? 420 : 310;
  body.Q.value = 1.0;
  body.gain.value = 2.4;

  const tame = ctx.createBiquadFilter();
  tame.type = 'peaking';
  tame.frequency.value = 3100;
  tame.Q.value = 1.2;
  tame.gain.value = voice === 'steelpan' ? -3.6 : -1.5;

  const gOut = ctx.createGain();
  const amp = Math.pow(vel, 1.36) * (voice === 'steelpan' ? 0.22 : 0.21);
  const pNode = ctx.createStereoPanner();
  pNode.pan.value = clamp(pan, -0.68, 0.68);

  if (zone) {
    const src = ctx.createBufferSource();
    src.buffer = zone.buffer;
    src.playbackRate.setValueAtTime(Math.pow(2, (midi - zone.midi) / 12), when);
    gOut.gain.setValueAtTime(0.0001, when);
    gOut.gain.linearRampToValueAtTime(amp, when + (voice === 'steelpan' ? 0.011 : 0.006));
    gOut.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(2.4, zone.buffer.duration));
    src.connect(lp);
    src.start(when);
    src.stop(when + Math.min(2.5, zone.buffer.duration) + 0.05);
  } else {
    const f0 = midiToHz(midi);
    const ratios =
      voice === 'steelpan'
        ? [[1, 1.0, 1.0], [2, 0.36, 0.52], [2.98, 0.11, 0.26]]
        : [[1, 1.0, 0.7], [3.98, 0.22, 0.24]];
    gOut.gain.setValueAtTime(0.0001, when);
    gOut.gain.linearRampToValueAtTime(amp * 0.56, when + 0.011);
    gOut.gain.exponentialRampToValueAtTime(0.0001, when + 1.3);
    for (const [r, w, d] of ratios) {
      const osc = ctx.createOscillator();
      const pg = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0 * r, when);
      pg.gain.setValueAtTime(w, when);
      pg.gain.exponentialRampToValueAtTime(0.001, when + 1.2 * d);
      osc.connect(pg);
      pg.connect(lp);
      osc.start(when);
      osc.stop(when + 1.35);
    }
  }

  lp.connect(body);
  body.connect(tame);
  tame.connect(gOut);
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
  const end = when + dur + 2.2;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 235;
  const gOut = ctx.createGain();
  const amp = vel * 0.17;
  gOut.gain.setValueAtTime(0.0001, when);
  gOut.gain.linearRampToValueAtTime(amp, when + Math.min(1.4, dur * 0.35));
  gOut.gain.linearRampToValueAtTime(amp * 0.86, when + dur);
  gOut.gain.exponentialRampToValueAtTime(0.0001, end);

  for (const [ratio, w] of [[1, 1.0], [2, 0.18]]) {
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
