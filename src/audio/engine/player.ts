/**
 * Vesper Real-Time Lookahead Scheduler & Offline Lossless WAV Renderer (v2 Seamless Morph).
 *
 * Key guarantees:
 *  - `updateEveningSeamless()`: morphs upcoming harmonies on Gravity / Pace / Voice tweaks
 *    WITHOUT closing AudioContext, cutting reverb tails, or resetting the clock!
 *  - Non-interrupting `setLoopRange()`: toggling Study Loop never kills AudioContext or jumps
 *    if already inside the bracket — playback smoothly wraps at the bracket end!
 *  - Organic human piano phrasing (hand independence, micro-rubato, expressive roll, pedal foley)
 *    & unhurried breathing Solaris steelpan ostinato!
 */
import { chordAtTime, stopAtTime } from '../core/composer';
import {
  clamp,
  mod,
  mulberry32,
  smoothstep,
  type ComposedChord,
  type ComposedEvening,
  type ComposedNote,
  type VoiceKey,
} from '../core/model';
import { encodeWavPCM16 } from '../core/wav';
import { VOICE_KEYS } from '../core/worlds';
import { createAcousticBus, type AcousticBus } from './bus';
import { MidiOutBridge } from './midi';
import { SampleBank, type BankStatus } from './samples';
import {
  triggerFoley,
  triggerHeldVoice,
  triggerMallet,
  triggerPiano,
  triggerSub,
  triggerSympatheticHalo,
} from './voices';

export interface LoopRange {
  startSec: number;
  endSec: number;
  label: string;
}

export class VesperPlayer {
  readonly bank: SampleBank;
  readonly midi = new MidiOutBridge();

  private ctx: AudioContext | null = null;
  private bus: AcousticBus | null = null;
  private evening: ComposedEvening | null = null;
  private playing = false;
  private playEpoch = 0;
  private volume = 0.78;
  private muted = false;

  private audioOrigin = 0; // audioCtx.currentTime corresponding to evening t = 0
  private pausedAt = 0;
  private schedTimer = 0;
  private scheduledChords = new Set<number>();
  private scheduledNotes = new Set<number>();
  private lastStopIdx = -1;
  private loopRange: LoopRange | null = null;
  private voiceEnergy = new Map<VoiceKey, number>();

  onEnded?: () => void;

  constructor(baseUrl: string) {
    this.bank = new SampleBank(baseUrl);
    for (const k of VOICE_KEYS) this.voiceEnergy.set(k, 0);
  }

  setBankListener(fn: (s: BankStatus) => void): void {
    this.bank.setProgressListener(fn);
  }

  /** Hard-replaces the evening (used for new seed, Atlas Home jump, or Sleep Coda). */
  setEvening(evening: ComposedEvening, seekSec?: number): void {
    this.evening = evening;
    this.loopRange = null;
    const target = seekSec !== undefined ? clamp(seekSec, 0, Math.max(0, evening.totalSec - 0.1)) : 0;
    this.pausedAt = target;
    this.scheduledChords.clear();
    this.scheduledNotes.clear();
    this.lastStopIdx = -1;

    if (this.ctx) {
      void this.bank.ensureVoices(this.ctx, this.activeVoicesIn(evening));
    }

    if (this.playing && this.ctx && this.bus) {
      void this.restartAt(target);
    }
  }

  /**
   * Seamlessly morphs upcoming harmonies in-place (Gravity, Suspension, Chromatic, Pace, Voice Mix)
   * WITHOUT stopping AudioContext, cutting reverb tails, or resetting the timeline!
   */
  updateEveningSeamless(evening: ComposedEvening): void {
    const curSec = this.getCurrentTime();
    const active = chordAtTime(evening, curSec);
    const keepIdx = active ? active.index : -1;

    this.evening = evening;

    // Preserve already-scheduled past/active chords & notes; clear only future indices so the new score plays next!
    for (const idx of [...this.scheduledChords]) {
      if (idx > keepIdx) this.scheduledChords.delete(idx);
    }
    this.scheduledNotes.clear();
    for (let i = 0; i < evening.melody.length; i++) {
      if (evening.melody[i].t <= curSec + 0.05) {
        this.scheduledNotes.add(i);
      }
    }

    if (this.ctx) {
      void this.bank.ensureVoices(this.ctx, this.activeVoicesIn(evening));
      if (this.bus && this.playing) {
        const st = stopAtTime(evening, curSec);
        this.bus.updateSpace(st.space, this.ctx.currentTime);
        this.tickScheduler();
      }
    }
  }

  /**
   * Non-interrupting Study Loop toggle: never kills AudioContext or cuts audio!
   * If already inside `[startSec, endSec]`, lets the current chord finish naturally and wraps smoothly.
   */
  setLoopRange(range: LoopRange | null): void {
    this.loopRange = range;
    if (!range) return;
    const cur = this.getCurrentTime();
    if (cur < range.startSec - 0.1 || cur > range.endSec - 0.1) {
      if (this.playing && this.ctx) {
        // Gentle timeline glide without tearing down AudioContext or reverb tails!
        this.audioOrigin = this.ctx.currentTime + 0.06 - range.startSec;
        this.scheduledChords.clear();
        this.scheduledNotes.clear();
        this.tickScheduler();
      } else {
        this.pausedAt = range.startSec;
      }
    }
  }

  getLoopRange(): LoopRange | null {
    return this.loopRange;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  getCurrentTime(): number {
    if (!this.evening) return 0;
    if (!this.playing || !this.ctx) return this.pausedAt;
    return clamp(this.ctx.currentTime - this.audioOrigin, 0, this.evening.totalSec + 2.5);
  }

  getVoiceLevels(): Record<VoiceKey, number> {
    const out = {} as Record<VoiceKey, number>;
    for (const k of VOICE_KEYS) {
      const cur = this.voiceEnergy.get(k) ?? 0;
      const decayed = this.playing ? cur * 0.935 : 0;
      this.voiceEnergy.set(k, decayed);
      out[k] = clamp(decayed, 0, 1);
    }
    return out;
  }

  setVolume(vol: number, muted = this.muted): void {
    this.volume = clamp(vol, 0, 1);
    this.muted = muted;
    if (this.bus && this.ctx) {
      const gain = this.muted ? 0 : Math.pow(this.volume, 1.35);
      this.bus.master.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.04);
    }
  }

  async play(): Promise<void> {
    if (!this.evening || this.playing) return;
    const epoch = ++this.playEpoch;

    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'playback' });
    }
    await this.ctx.resume();
    if (epoch !== this.playEpoch) return;

    const startFrom = this.pausedAt >= this.evening.totalSec - 0.4 ? 0 : this.pausedAt;
    const stop = stopAtTime(this.evening, startFrom);
    this.bus = createAcousticBus(this.ctx, stop.space, this.muted ? 0 : Math.pow(this.volume, 1.35));

    // Load the active stop's voices first so startup stays lightweight & click-free
    void this.bank.ensureVoices(this.ctx, this.activeVoicesInStop(stop)).then(() => {
      if (this.ctx && this.evening && epoch === this.playEpoch) {
        void this.bank.ensureVoices(this.ctx, this.activeVoicesIn(this.evening));
      }
    });

    const now = this.ctx.currentTime;
    this.bus.gate.gain.setValueAtTime(0.0001, now);
    this.bus.gate.gain.linearRampToValueAtTime(1.0, now + 0.35);

    this.audioOrigin = now + 0.06 - startFrom;
    this.scheduledChords.clear();
    this.scheduledNotes.clear();
    this.lastStopIdx = stop.index;
    this.playing = true;

    this.tickScheduler();
    window.clearInterval(this.schedTimer);
    this.schedTimer = window.setInterval(() => this.tickScheduler(), 220);
  }

  async pause(): Promise<void> {
    const epoch = ++this.playEpoch;
    window.clearInterval(this.schedTimer);
    if (!this.playing) return;

    this.pausedAt = this.getCurrentTime();
    this.playing = false;
    this.midi.allNotesOff();

    if (this.bus && this.ctx) {
      const now = this.ctx.currentTime;
      this.bus.gate.gain.cancelScheduledValues(now);
      this.bus.gate.gain.setValueAtTime(this.bus.gate.gain.value, now);
      this.bus.gate.gain.linearRampToValueAtTime(0.0001, now + 0.32);

      const oldCtx = this.ctx;
      window.setTimeout(() => {
        if (epoch === this.playEpoch && !this.playing) {
          void oldCtx.suspend();
        }
      }, 380);
    }
  }

  seek(sec: number): void {
    if (!this.evening) return;
    const clamped = clamp(sec, 0, Math.max(0, this.evening.totalSec - 0.1));
    this.pausedAt = clamped;
    if (this.playing) {
      void this.restartAt(clamped);
    }
  }

  private async restartAt(sec: number): Promise<void> {
    const epoch = ++this.playEpoch;
    window.clearInterval(this.schedTimer);
    this.midi.allNotesOff();
    if (this.ctx) {
      try {
        await this.ctx.close();
      } catch {
        // Ignore
      }
      this.ctx = null;
      this.bus = null;
    }
    if (epoch !== this.playEpoch) return;
    this.playing = false;
    this.pausedAt = sec;
    await this.play();
  }

  private activeVoicesInStop(stop: ComposedEvening['stops'][number]): VoiceKey[] {
    const priority: VoiceKey[] = ['piano', 'strings', 'steelpan', 'harmonium', 'pipeOrgan', 'clarinet', 'glass', 'wood', 'sub'];
    return priority.filter((k) => stop.mix[k] > 0.05);
  }

  private activeVoicesIn(evening: ComposedEvening): VoiceKey[] {
    const ordered: VoiceKey[] = [];
    const priority: VoiceKey[] = ['piano', 'strings', 'steelpan', 'harmonium', 'pipeOrgan', 'clarinet', 'glass', 'wood', 'sub'];
    for (const k of priority) {
      if (evening.stops.some((s) => s.mix[k] > 0.05)) ordered.push(k);
    }
    return ordered;
  }

  private tickScheduler(): void {
    if (!this.playing || !this.ctx || !this.bus || !this.evening) return;
    const nowAudio = this.ctx.currentTime;
    const curSec = nowAudio - this.audioOrigin;

    // Handle Theory Companion Loop-on-Tap cleanly without destroying AudioContext!
    if (this.loopRange && curSec >= this.loopRange.endSec - 0.18) {
      this.audioOrigin = nowAudio + 0.08 - this.loopRange.startSec;
      this.scheduledChords.clear();
      this.scheduledNotes.clear();
      return;
    }

    // Handle piece / evening end
    if (curSec >= this.evening.totalSec + 2.8) {
      if (this.evening.isSleepCoda) {
        void this.pause();
        this.pausedAt = 0;
        this.onEnded?.();
        return;
      }
      this.audioOrigin = nowAudio + 0.4;
      this.scheduledChords.clear();
      this.scheduledNotes.clear();
      return;
    }

    // Update room acoustics smoothly when crossing into a new Journey Stop
    const stop = stopAtTime(this.evening, Math.max(0, curSec));
    if (stop.index !== this.lastStopIdx) {
      this.lastStopIdx = stop.index;
      this.bus.updateSpace(stop.space, nowAudio);
    }

    const horizonSec = curSec + 2.0;

    // Schedule upcoming chords inside lookahead window
    for (const c of this.evening.chords) {
      if (c.at > horizonSec) break;
      if (c.at + c.dur < curSec - 0.1) continue;
      if (this.scheduledChords.has(c.index)) continue;
      this.scheduledChords.add(c.index);
      const when = this.audioOrigin + c.at;
      const chordStop = this.evening.stops[c.stopIndex] ?? stop;
      this.renderChord(this.ctx, this.bus, c, chordStop.mix, Math.max(nowAudio + 0.01, when), true);
    }

    // Schedule upcoming Viterbi melody & Tintinnabuli notes
    for (let i = 0; i < this.evening.melody.length; i++) {
      const n = this.evening.melody[i];
      if (n.t > horizonSec) break;
      if (n.t < curSec - 0.08) continue;
      if (this.scheduledNotes.has(i)) continue;
      this.scheduledNotes.add(i);
      const chord = this.evening.chords[n.chordIdx];
      if (!chord) continue;
      const chordStop = this.evening.stops[chord.stopIndex] ?? stop;
      const when = Math.max(nowAudio + 0.01, this.audioOrigin + n.t);
      this.renderMelodyNote(this.ctx, this.bus, n, chord, chordStop.mix, when, true);
    }
  }

  private bumpVoice(v: VoiceKey, level: number): void {
    this.voiceEnergy.set(v, Math.max(this.voiceEnergy.get(v) ?? 0, clamp(level, 0, 1)));
  }

  private renderChord(
    ctx: BaseAudioContext,
    bus: AcousticBus,
    c: ComposedChord,
    mix: Record<VoiceKey, number>,
    t0: number,
    live: boolean,
  ): void {
    const rnd = mulberry32(c.index * 7919 + 13);
    const d = c.density;
    const [bass, u1, u2, u3] = c.voicing;
    const delayMs = live && ctx instanceof AudioContext ? Math.max(0, (t0 - ctx.currentTime) * 1000) : 0;

    // 1. Deep Sub-Bass
    if (mix.sub > 0.04 && d > 0.22) {
      const subMidi = bass > 41 ? bass - 12 : bass;
      const v = mix.sub * (0.44 + 0.54 * d);
      triggerSub(ctx, bus, t0, subMidi, c.dur, v);
      if (live) this.bumpVoice('sub', v);
    }

    // 2. Organic Felt Piano (Human chord-roll, hand separation, pedal foley, sympathetic halo!)
    if (mix.piano > 0.04) {
      const baseVel = mix.piano * (0.42 + 0.36 * d);
      // Expressive organic roll: more intimate = gentler, wider unhurried hand roll
      const roll = 0.026 + c.intimacy * 0.028 + (c.isArrival ? 0.018 : 0);
      const j = () => (rnd() - 0.5) * 0.011;

      if (live) {
        this.bumpVoice('piano', baseVel);
        // Realistic sustain pedal lift + gentle re-depress on chord change
        triggerFoley(ctx, bus, this.bank, 'pedalOff', Math.max(0, t0 - 0.09), c.intimacy, c.index);
        triggerFoley(ctx, bus, this.bank, 'pedalOn', Math.max(0, t0 + 0.04), c.intimacy, c.index + 1);
        this.midi.sendNote(bass, baseVel * 0.85, c.dur, delayMs, 0);
        this.midi.sendNote(u1, baseVel * 0.66, c.dur, delayMs + roll * 1000, 0);
        this.midi.sendNote(u2, baseVel * 0.70, c.dur, delayMs + roll * 2000, 0);
      }

      triggerPiano(ctx, bus, this.bank, t0, bass, c.dur * 1.12, baseVel * (0.86 + (rnd() - 0.5) * 0.06), -0.22, false, c.intimacy);
      triggerPiano(ctx, bus, this.bank, t0 + roll + j(), u1, c.dur * 1.04, baseVel * (0.64 + (rnd() - 0.5) * 0.07), -0.06, false, c.intimacy);
      triggerPiano(ctx, bus, this.bank, t0 + roll * 2.05 + j(), u2, c.dur * 1.0, baseVel * (0.68 + (rnd() - 0.5) * 0.07), 0.10, false, c.intimacy);

      // Real Mid-Chord 4-3 / 9-8 Suspension Resolution!
      if (c.suspension) {
        const diffUp = mod(c.suspension.heldPc - u3);
        const heldMidi = u3 + (diffUp > 6 ? diffUp - 12 : diffUp);
        const stepDown = mod(c.suspension.heldPc - c.suspension.resolvePc);
        const resMidi = heldMidi - (stepDown <= 2 ? stepDown : 1);
        const resAt = t0 + c.dur * c.suspension.resolveAt * c.rubato;
        triggerPiano(ctx, bus, this.bank, t0 + roll * 3.1 + j(), heldMidi, c.dur * c.suspension.resolveAt, baseVel * 0.94, 0.22, true, c.intimacy);
        triggerPiano(ctx, bus, this.bank, resAt, resMidi, c.dur * (1 - c.suspension.resolveAt) + 0.5, baseVel * 0.78, 0.22, true, c.intimacy);
        if (live) {
          this.midi.sendNote(heldMidi, baseVel * 0.9, c.dur * c.suspension.resolveAt, delayMs + roll * 3100, 0);
          this.midi.sendNote(resMidi, baseVel * 0.78, c.dur * (1 - c.suspension.resolveAt), delayMs + c.dur * c.suspension.resolveAt * 1000, 0);
        }
      } else {
        triggerPiano(ctx, bus, this.bank, t0 + roll * 3.15 + j(), u3, c.dur * 1.08, baseVel * 1.02, 0.22, true, c.intimacy);
        if (live) this.midi.sendNote(u3, baseVel * 1.0, c.dur, delayMs + roll * 3150, 0);
      }

      // Gentle, expressive LH inner breath notes (sparse & lyrical, never mechanical!)
      if (d > 0.36 && c.dur > 4.4) {
        const breathStep = (c.dur / 4) * c.rubato;
        const inner = [u1, u2, bass + 12];
        const slots = d > 0.62 ? [1, 2, 3] : [1, 3];
        for (const s of slots) {
          const at = t0 + s * breathStep + (rnd() - 0.5) * 0.025;
          if (at < t0 + c.dur - 0.55) {
            const shape = s === 2 ? 0.54 : 0.44;
            triggerPiano(
              ctx,
              bus,
              this.bank,
              at,
              inner[(s + c.index) % inner.length],
              breathStep * 1.75,
              baseVel * shape * (0.92 + rnd() * 0.16),
              -0.08 + s * 0.06,
              false,
              c.intimacy,
            );
          }
        }
      }

      // Real-Time Sympathetic String Resonance Halo!
      if (c.intimacy > 0.45) {
        triggerSympatheticHalo(ctx, bus, t0 + 0.06, bass + 12, c.dur * 0.96, baseVel);
      }
      if (live) {
        triggerFoley(ctx, bus, this.bank, 'damper', t0 + c.dur - 0.12, c.intimacy, c.index + 3);
      }
    }

    // 3. Chamber Strings (3-chair seating + messa di voce + delayed vibrato bloom!)
    if (mix.strings > 0.04 && d > 0.18) {
      const sVel = mix.strings * smoothstep((d - 0.16) / 0.65) * 0.88;
      if (sVel > 0.04) {
        if (live) this.bumpVoice('strings', sVel);
        // Cello (right-center), Viola (center-left), Violin I (left)
        triggerHeldVoice(ctx, bus, this.bank, 'strings', t0, u1, c.dur, sVel * 0.88, 0.28, false);
        triggerHeldVoice(ctx, bus, this.bank, 'strings', t0 + 0.22, u2, c.dur * 0.95, sVel * 0.84, -0.24, false);
        if (d > 0.48) {
          triggerHeldVoice(ctx, bus, this.bank, 'strings', t0 + 0.42, u3 + 12, c.dur * 0.90, sVel * 0.68, -0.44, false);
        }
        if (c.suspension && d > 0.38) {
          const diffUp = mod(c.suspension.heldPc - u3);
          const hM = u3 + (diffUp > 6 ? diffUp - 12 : diffUp);
          const split = c.dur * c.suspension.resolveAt;
          triggerHeldVoice(ctx, bus, this.bank, 'strings', t0, hM, split, sVel * 0.76, -0.38, true);
          triggerHeldVoice(ctx, bus, this.bank, 'strings', t0 + split - 0.18, hM - 1, c.dur - split + 0.25, sVel * 0.70, -0.38, true);
        }
      }
    }

    // 4. Bellows Harmonium & Quiet Pipe Organ
    if (mix.harmonium > 0.04 && d > 0.16) {
      const hVel = mix.harmonium * (0.36 + 0.52 * d);
      if (live) this.bumpVoice('harmonium', hVel);
      triggerHeldVoice(ctx, bus, this.bank, 'harmonium', t0, bass + 12, c.dur, hVel, -0.18, false);
      triggerHeldVoice(ctx, bus, this.bank, 'harmonium', t0 + 0.16, u2, c.dur * 0.95, hVel * 0.74, 0.18, false);
    }

    if (mix.pipeOrgan > 0.04 && d > 0.12) {
      const oVel = mix.pipeOrgan * (0.34 + 0.48 * d);
      if (live) this.bumpVoice('pipeOrgan', oVel);
      triggerHeldVoice(ctx, bus, this.bank, 'pipeOrgan', t0, bass + 12, c.dur * 1.02, oVel, 0, false);
      if (d > 0.38) {
        triggerHeldVoice(ctx, bus, this.bank, 'pipeOrgan', t0 + 0.18, u1, c.dur * 0.95, oVel * 0.70, -0.14, false);
      }
    }

    // 5. Breathy Tape Clarinet (enters with organic rests on alternating phrases)
    if (mix.clarinet > 0.06 && d > 0.26 && c.index % 2 === 0) {
      const cVel = mix.clarinet * (0.45 + 0.44 * d);
      if (live) this.bumpVoice('clarinet', cVel);
      triggerHeldVoice(ctx, bus, this.bank, 'clarinet', t0 + 0.32, u2, c.dur * 0.72, cVel, -0.16, true);
    }

    // 6. Orbital Steelpan (Unhurried, breathing Solaris ostinato — spacious, never rushed!)
    if (mix.steelpan > 0.06) {
      const step = 0.36 * c.rubato;
      const pool = [u1, u2, u3, u1 + 12];
      const count = Math.floor(c.dur / step);
      if (live) this.bumpVoice('steelpan', mix.steelpan * (0.48 + 0.48 * d));
      for (let s = 0; s < count; s++) {
        const beat = s % 8;
        // Spacious hypnotic Solaris pattern: 0, 3, 5 (and occasional 6 on fuller sections), letting echo bloom!
        const carry =
          beat === 0 || beat === 3 || beat === 5 || (d > 0.56 && beat === 6) || (d > 0.74 && beat === 2);
        if (!carry) continue;
        // Natural dynamic ebb/flow over the long 9s chord
        const wave = 0.78 + 0.22 * Math.sin((s / Math.max(1, count)) * Math.PI);
        const m = pool[(beat === 0 ? 0 : beat === 3 ? 2 : beat === 5 ? 1 : 3) % pool.length];
        const pVel = mix.steelpan * (beat === 0 ? 0.82 : beat === 5 ? 0.68 : 0.52) * (0.5 + 0.45 * d) * wave;
        triggerMallet(ctx, bus, this.bank, 'steelpan', t0 + s * step + (rnd() - 0.5) * 0.012, m, pVel, beat % 2 ? 0.26 : -0.26);
      }
    }

    if (mix.wood > 0.06 && d > 0.24) {
      const step = 0.48 * c.rubato;
      const pool = [u1, u2, u3];
      const count = Math.floor(c.dur / step);
      if (live) this.bumpVoice('wood', mix.wood * d);
      for (let s = 0; s < count; s++) {
        if (s % 3 !== 0 && !(d > 0.62 && s % 3 === 2)) continue;
        const m = pool[s % pool.length];
        triggerMallet(ctx, bus, this.bank, 'wood', t0 + s * step + (rnd() - 0.5) * 0.012, m, mix.wood * (0.42 + 0.38 * d), s % 2 ? -0.3 : 0.3);
      }
    }

    // 7. Bowed Glass Shimmer
    if (mix.glass > 0.06 && d > 0.26) {
      const gVel = mix.glass * d * 0.82;
      if (live) this.bumpVoice('glass', gVel);
      triggerHeldVoice(ctx, bus, this.bank, 'glass', t0 + 0.3, u3 + 12, c.dur * 0.9, gVel, -0.38, false);
    }
  }

  private renderMelodyNote(
    ctx: BaseAudioContext,
    bus: AcousticBus,
    n: ComposedNote,
    chord: ComposedChord,
    mix: Record<VoiceKey, number>,
    when: number,
    live: boolean,
  ): void {
    const delayMs = live && ctx instanceof AudioContext ? Math.max(0, (when - ctx.currentTime) * 1000) : 0;

    if (mix.piano > 0.22) {
      const v = n.vel * mix.piano * 1.12;
      triggerPiano(ctx, bus, this.bank, when, n.midi, n.dur * 1.18, v, 0.14, true, chord.intimacy);
      if (live) {
        this.bumpVoice('piano', v);
        this.midi.sendNote(n.midi, v, n.dur, delayMs, 1);
      }
    } else if (mix.clarinet > 0.35) {
      const v = n.vel * mix.clarinet * 0.94;
      triggerHeldVoice(ctx, bus, this.bank, 'clarinet', when, n.midi, n.dur * 1.08, v, 0.12, true);
      if (live) {
        this.bumpVoice('clarinet', v);
        this.midi.sendNote(n.midi, v, n.dur, delayMs, 1);
      }
    } else if (mix.strings > 0.28) {
      const v = n.vel * mix.strings * 0.9;
      triggerHeldVoice(ctx, bus, this.bank, 'strings', when, n.midi, n.dur * 1.15, v, -0.14, true);
      if (live) {
        this.bumpVoice('strings', v);
        this.midi.sendNote(n.midi, v, n.dur, delayMs, 1);
      }
    }

    // Arvo Pärt Tintinnabuli accompanying triad T-voice!
    if (n.tintinnabuliMidi !== undefined && mix.strings > 0.2 && chord.density > 0.3) {
      const tv = n.vel * mix.strings * 0.7;
      triggerHeldVoice(ctx, bus, this.bank, 'strings', when + 0.06, n.tintinnabuliMidi, n.dur * 1.25, tv, 0.24, true);
      if (live) this.midi.sendNote(n.tintinnabuliMidi, tv, n.dur, delayMs + 60, 2);
    }
  }

  /** Renders the entire composed evening to a lossless 44.1 kHz 16-bit stereo WAV Blob. */
  async renderOfflineWav(evening: ComposedEvening): Promise<Blob> {
    const rate = 44100;
    const totalSec = Math.min(evening.totalSec + 4.5, 420);
    const off = new OfflineAudioContext(2, Math.ceil(totalSec * rate), rate);
    const bus = createAcousticBus(off, evening.stops[0].space, 0.9);

    for (const c of evening.chords) {
      if (c.at > totalSec - 2) break;
      const st = evening.stops[c.stopIndex] ?? evening.stops[0];
      this.renderChord(off, bus, c, st.mix, 0.08 + c.at, false);
    }
    for (const n of evening.melody) {
      if (n.t > totalSec - 2) break;
      const chord = evening.chords[n.chordIdx];
      if (!chord) continue;
      const st = evening.stops[chord.stopIndex] ?? evening.stops[0];
      this.renderMelodyNote(off, bus, n, chord, st.mix, 0.08 + n.t, false);
    }

    const rendered = await off.startRendering();
    const wavBuf = encodeWavPCM16(rendered.getChannelData(0), rendered.getChannelData(1), rate);
    return new Blob([wavBuf], { type: 'audio/wav' });
  }

  dispose(): void {
    window.clearInterval(this.schedTimer);
    this.midi.allNotesOff();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.bus = null;
    }
  }
}
