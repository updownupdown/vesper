/**
 * Hybrid Studio Sample + Physical Modeling Voice Renderer (v3 Multi-Velocity & Living Swells).
 *
 * Upgrades built in:
 *  - True Multi-Velocity Crossfade Piano: Salamander Grand v3 `v2` (pp whisper-soft, CC-BY-3.0)
 *    equal-power crossfaded into Osiris Felt Piano (mf, CC0-1.0) + neighbor-zone Round-Robin!
 *  - Living In-Chord Breath LFO on sustained strings, harmonium, pipe organ & bowed glass
 *    (slow 0.11..0.17 Hz filter & bow-pressure swell so 8-14s chords breathe organically!)
 *  - Granular Shimmer Cloud sends on ethereal high strings, bowed glass & sympathetic piano air.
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

/**
 * Multi-Velocity Organic Felt & Una Corda Piano:
 *  - Equal-power velocity crossfade between Salamander Grand v3 `v2` (pp soft-touch) & Osiris Felt (mf)
 *  - Neighbor-zone Round-Robin prevents repeated-note robotic phasing
 *  - Intimacy-mapped felt hammer wool darkness, wooden keybed thump & soundboard cabinet EQ
 */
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
  hitIdx = 0,
): void {
  if (when < 0) return;
  const feltZone = bank.getNearestZone('piano', midi, hitIdx);
  const softZone = bank.getSoftPianoZone(midi, hitIdx + 1);

  const pNode = ctx.createStereoPanner();
  pNode.pan.value = clamp(pan * 0.55 + (midi - 60) * 0.014, -0.62, 0.62);

  // Velocity-mapped felt hammer darkness + realistic upper-partial exponential decay
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.58;
  const feltDark = 1.0 - clamp(intimacy - 0.45, 0, 0.55) * 0.34;
  const startCut = clamp(
    (720 + Math.pow(vel, 1.15) * 2650 + (isCantabile ? 720 : 0)) *
      feltDark *
      Math.pow(0.982, Math.max(0, midi - 60)),
    440,
    5400,
  );
  const tailCut = Math.max(290, startCut * 0.35);
  lp.frequency.setValueAtTime(startCut, when);
  lp.frequency.exponentialRampToValueAtTime(tailCut, when + Math.min(dur + 2.4, 5.8));

  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = midi < 50 ? 155 : 340;
  body.Q.value = 0.85;
  body.gain.value = midi < 50 ? 2.4 : 2.0;

  const velvet = ctx.createBiquadFilter();
  velvet.type = 'peaking';
  velvet.frequency.value = 2650;
  velvet.Q.value = 1.1;
  velvet.gain.value = -1.8 * feltDark;

  const gOut = ctx.createGain();
  const amp = Math.pow(clamp(vel, 0.05, 1.25), 1.18) * (isCantabile ? 0.36 : 0.255) * Math.pow(0.992, Math.max(0, midi - 64));
  const totalDur = Math.min(dur + 2.8, 7.2);

  // Close-mic wooden felt-hammer keybed thump on intimate passages
  if (intimacy > 0.48 && amp > 0.028) {
    const thump = ctx.createBufferSource();
    thump.buffer = bus.noiseBuf;
    const tbp = ctx.createBiquadFilter();
    tbp.type = 'bandpass';
    tbp.frequency.value = clamp(150 + (midi - 36) * 2.4, 130, 290);
    tbp.Q.value = 1.6;
    const tg = ctx.createGain();
    const thAmp = amp * 0.14 * clamp((intimacy - 0.45) / 0.5);
    tg.gain.setValueAtTime(0.0001, when);
    tg.gain.linearRampToValueAtTime(thAmp, when + 0.007);
    tg.gain.exponentialRampToValueAtTime(0.0001, when + 0.048);
    thump.connect(tbp);
    tbp.connect(tg);
    tg.connect(pNode);
    thump.start(when, (midi * 0.13 + hitIdx * 0.19) % 0.9);
    thump.stop(when + 0.06);
  }

  if (feltZone || softZone) {
    // Equal-power multi-velocity crossfade: soft pp (Salamander v2) <-> expressive mf (Osiris Felt)
    const xU = clamp((vel - 0.34) / 0.40, 0, 1);
    const softGainVal = softZone ? (feltZone ? Math.cos(xU * Math.PI * 0.5) : 1.0) : 0;
    const feltGainVal = feltZone ? (softZone ? Math.sin(xU * Math.PI * 0.5) : 1.0) : 0;

    // Subtle acoustic string realism (< +-0.9 cents) while locked tightly to A4 = 440 Hz!
    const microDetune = ((((midi * 73 + hitIdx * 31) % 19) - 9) / 9) * 0.8;
    const atk = clamp(0.022 - vel * 0.015, 0.005, 0.022);
    let maxZoneDur = 6.2;

    if (softZone && softGainVal > 0.04) {
      const sSrc = ctx.createBufferSource();
      sSrc.buffer = softZone.buffer;
      sSrc.playbackRate.setValueAtTime(Math.pow(2, (midi - softZone.midi) / 12), when);
      sSrc.detune.setValueAtTime(softZone.detuneCents + microDetune - 0.35, when);
      const sg = ctx.createGain();
      sg.gain.value = softGainVal * 0.98;
      sSrc.connect(sg);
      sg.connect(lp);
      const stopT = Math.min(totalDur, softZone.buffer.duration);
      maxZoneDur = Math.max(maxZoneDur, stopT);
      sSrc.start(when);
      sSrc.stop(when + stopT + 0.05);
    }

    if (feltZone && feltGainVal > 0.04) {
      const fSrc = ctx.createBufferSource();
      fSrc.buffer = feltZone.buffer;
      fSrc.playbackRate.setValueAtTime(Math.pow(2, (midi - feltZone.midi) / 12), when);
      fSrc.detune.setValueAtTime(feltZone.detuneCents + microDetune + 0.35, when);
      const fg = ctx.createGain();
      fg.gain.value = feltGainVal;
      fSrc.connect(fg);
      fg.connect(lp);
      const stopT = Math.min(totalDur, feltZone.buffer.duration);
      maxZoneDur = Math.max(maxZoneDur, stopT);
      fSrc.start(when);
      fSrc.stop(when + stopT + 0.05);
    }

    const playEnd = Math.min(totalDur, maxZoneDur);
    const holdUntil = Math.min(dur * 0.92, Math.max(0.25, playEnd - 0.85));
    gOut.gain.setValueAtTime(0.0001, when);
    gOut.gain.linearRampToValueAtTime(amp, when + atk);
    gOut.gain.setTargetAtTime(amp * 0.62, when + atk, Math.max(0.48, holdUntil * 0.58));
    gOut.gain.setValueAtTime(amp * 0.48, when + holdUntil);
    gOut.gain.exponentialRampToValueAtTime(0.0001, when + playEnd);

    lp.connect(body);
    body.connect(velvet);
    velvet.connect(gOut);
    gOut.connect(pNode);
    pNode.connect(bus.dryIn);
    if (isCantabile && midi >= 67) {
      const sSend = ctx.createGain();
      sSend.gain.value = 0.16;
      pNode.connect(sSend);
      sSend.connect(bus.shimmerIn);
    }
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
 * - Messa di voce expressive swell + Living In-Chord Breath LFO (0.11..0.17 Hz filter & bow pressure!)
 * - Body-Formant Anchor EQ + Delayed Vibrato Bloom (0.68s) + Granular Shimmer Cloud send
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
      ? Math.min(1.25, dur * 0.36)
      : Math.min(2.35, dur * 0.44);
  const rel = isSolo ? 1.65 : 2.85;
  const end = when + dur + rel;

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
  lp.frequency.setValueAtTime(hiCut * 0.60, when);
  lp.frequency.linearRampToValueAtTime(hiCut, when + atk);
  lp.frequency.linearRampToValueAtTime(hiCut * 0.84, when + dur);
  lp.frequency.exponentialRampToValueAtTime(Math.max(380, hiCut * 0.42), end);

  const gOut = ctx.createGain();
  const baseScale =
    voice === 'strings'
      ? isSolo
        ? 0.165
        : 0.132
      : voice === 'harmonium'
        ? 0.138
        : voice === 'pipeOrgan'
          ? 0.118
          : voice === 'clarinet'
            ? 0.155
            : 0.092;
  const peak = Math.pow(clamp(vel, 0.05, 1.25), 1.15) * baseScale;
  const crestAt = when + Math.min(dur * 0.68, atk + dur * 0.24);
  gOut.gain.setValueAtTime(0.0001, when);
  gOut.gain.linearRampToValueAtTime(peak * 0.88, when + atk);
  gOut.gain.linearRampToValueAtTime(peak, crestAt);
  gOut.gain.linearRampToValueAtTime(peak * 0.78, when + dur);
  gOut.gain.exponentialRampToValueAtTime(0.0001, end);

  // Living In-Chord Breath LFO: slow organic bow/bellows/filter swell on long held notes (>= 4.5s)!
  const breathGain = ctx.createGain();
  breathGain.gain.value = 1.0;
  if (dur >= 4.5 && voice !== 'clarinet') {
    const bOsc = ctx.createOscillator();
    bOsc.type = 'sine';
    bOsc.frequency.value = 0.11 + ((midi * 13) % 7) * 0.011;
    const bFilterDepth = ctx.createGain();
    bFilterDepth.gain.value = voice === 'glass' ? 210 : 140;
    const bAmpDepth = ctx.createGain();
    bAmpDepth.gain.value = 0.075;
    bOsc.connect(bFilterDepth);
    bFilterDepth.connect(lp.frequency);
    bOsc.connect(bAmpDepth);
    bAmpDepth.connect(breathGain.gain);
    bOsc.start(when);
    bOsc.stop(end + 0.05);
  }

  // Senza-Vibrato -> Delayed Vibrato Bloom (0.68s onset delay, subtle concert-pitch vibrato!)
  const useVib = voice === 'strings' || voice === 'clarinet';
  const vibOsc = useVib ? ctx.createOscillator() : null;
  const vibGain = useVib ? ctx.createGain() : null;
  if (vibOsc && vibGain) {
    vibOsc.frequency.value = voice === 'clarinet' ? 4.8 : isSolo ? 5.0 : 4.35 + (midi % 5) * 0.12;
    vibGain.gain.setValueAtTime(0, when);
    vibGain.gain.setValueAtTime(0, when + Math.min(0.68, dur * 0.36));
    vibGain.gain.linearRampToValueAtTime(isSolo ? 5.8 : 3.0, when + Math.min(2.1, dur * 0.82));
    vibOsc.connect(vibGain);
    vibOsc.start(when);
    vibOsc.stop(end + 0.05);
  }

  const pNode = ctx.createStereoPanner();
  pNode.pan.value = clamp(pan, -0.72, 0.72);

  if (zone) {
    const rate = Math.pow(2, (midi - zone.midi) / 12);
    // Tight concert-pitch ensemble spread (+-2.1 cents) with exact baked-in zone pitch correction!
    const detunes = isSolo || voice === 'clarinet' || voice === 'glass' ? [0] : [-2.1, 2.1];
    for (const det of detunes) {
      const src = ctx.createBufferSource();
      src.buffer = zone.buffer;
      src.loop = true;
      src.playbackRate.setValueAtTime(rate, when);
      src.detune.setValueAtTime(zone.detuneCents + det, when);
      if (vibGain) vibGain.connect(src.detune);
      src.connect(lp);
      const offset = Math.abs(midi * 0.41 + det) % Math.max(0.2, zone.buffer.duration * 0.6);
      src.start(when, offset);
      src.stop(end + 0.05);
    }
  } else {
    const f0 = midiToHz(midi);
    const waveType: OscillatorType = voice === 'glass' ? 'sine' : voice === 'pipeOrgan' ? 'triangle' : 'sawtooth';
    const detunes = isSolo ? [0, 2.4] : [-2.8, 0, 2.8];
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
    rg.gain.linearRampToValueAtTime(peak * (voice === 'harmonium' ? 0.07 : 0.095), when + 0.18);
    rg.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(0.75, dur));
    ns.connect(rbp);
    rbp.connect(rg);
    rg.connect(pNode);
    ns.start(when, (midi * 0.17) % 0.8);
    ns.stop(when + Math.min(0.85, dur) + 0.05);
  }

  lp.connect(body);
  body.connect(gOut);
  gOut.connect(breathGain);
  breathGain.connect(pNode);
  pNode.connect(bus.dryIn);

  // Feed true Granular Pitch-Shifted Shimmer Cloud on high strings, bowed glass & soft cathedral organ!
  if (voice === 'glass' || (voice === 'strings' && midi >= 67) || (voice === 'pipeOrgan' && midi >= 60)) {
    pNode.connect(bus.shimmerIn);
  }
}

/** Struck Mallets (Orbital Rubber-Mallet Steelpan & Warm Rosewood) with exact pitch calibration & Round-Robin. */
export function triggerMallet(
  ctx: BaseAudioContext,
  bus: AcousticBus,
  bank: SampleBank,
  voice: 'steelpan' | 'wood',
  when: number,
  midi: number,
  vel: number,
  pan = 0,
  hitIdx = 0,
): void {
  if (when < 0) return;
  const zone = bank.getNearestZone(voice, midi, hitIdx);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.6;
  const cut0 = voice === 'steelpan' ? 1480 + vel * 920 : 2150 + vel * 850;
  lp.frequency.setValueAtTime(cut0, when);
  lp.frequency.exponentialRampToValueAtTime(voice === 'steelpan' ? 460 : 540, when + 1.25);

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
  const amp = Math.pow(clamp(vel, 0.05, 1.25), 1.18) * (voice === 'steelpan' ? 0.21 : 0.20);
  const pNode = ctx.createStereoPanner();
  pNode.pan.value = clamp(pan, -0.68, 0.68);

  if (zone) {
    const src = ctx.createBufferSource();
    src.buffer = zone.buffer;
    src.playbackRate.setValueAtTime(Math.pow(2, (midi - zone.midi) / 12), when);
    src.detune.setValueAtTime(zone.detuneCents, when);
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
  if (voice === 'steelpan') {
    const sSend = ctx.createGain();
    sSend.gain.value = 0.26;
    pNode.connect(sSend);
    sSend.connect(bus.shimmerIn);
  }
}

/** Balanced Deep Sub-Bass (warm, supportive low end — never overpowering or boomy). */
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
  const end = when + dur + 2.0;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 34;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 175;
  const gOut = ctx.createGain();
  const amp = clamp(vel, 0.05, 1.2) * 0.094;
  gOut.gain.setValueAtTime(0.0001, when);
  gOut.gain.linearRampToValueAtTime(amp, when + Math.min(1.4, dur * 0.35));
  gOut.gain.linearRampToValueAtTime(amp * 0.86, when + dur);
  gOut.gain.exponentialRampToValueAtTime(0.0001, end);

  for (const [ratio, w] of [[1, 1.0], [2, 0.16]]) {
    const osc = ctx.createOscillator();
    const pg = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0 * ratio, when);
    pg.gain.value = w;
    osc.connect(pg);
    pg.connect(hp);
    osc.start(when);
    osc.stop(end + 0.05);
  }
  hp.connect(lp);
  lp.connect(gOut);
  gOut.connect(bus.dryIn);
}
