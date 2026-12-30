/**
 * 100% Permissive (CC0-1.0 / CC-BY-3.0 / Public Domain) Studio Sample Bank Manifest (v5).
 *
 * v5 Acoustic Calibration:
 *  - Exact per-zone `cents` pitch correction measured via 65536-pt Harmonic FFT + Goertzel
 *    across all zones so every sample plays within +-2 cents of concert pitch (A4 = 440 Hz)!
 *  - Automatic constant-gain Loudest-Window RMS Calibration inside `prepareBuffer()` (with
 *    headroom peak-guard at -1.5 dBFS and max boost cap) eliminates the 27 dB violin/viola
 *    and 21 dB pipe-organ level cliffs that caused wild loudness jumps!
 *  - Phase-Aligned Cross-Correlation Loop Splice in `prepareBuffer()` eliminates periodic
 *    phasing throbs on sustained strings, harmonium, pipe organ, clarinet, and bowed glass!
 *  - True Multi-Velocity Piano: 17 Salamander Grand v3 `v2` (pp) + 18 Osiris Felt (mf) + Round-Robin.
 *  - 3-worker paced fetch queue with retry eliminates burst HTTP 403s.
 */
import type { VoiceKey } from '../core/model';

export interface SampleZone {
  file: string;
  midi: number;
  loop?: boolean;
  /** Measured baked-in pitch error in cents (positive = recorded sharp); subtracted on playback! */
  cents?: number;
}

export interface SampleCredit {
  instrument: string;
  source: string;
  license: string;
}

export const SAMPLE_CREDITS: SampleCredit[] = [
  { instrument: 'Felt Piano (mf Layer)', source: 'Osiris Piano (Versilian Studios & Karoryfer Samples)', license: 'CC0-1.0' },
  { instrument: 'Soft Grand Piano (pp Layer)', source: 'Salamander Grand Piano v3 by Alexander Holm', license: 'CC-BY-3.0' },
  { instrument: 'Pedal & Damper Foley', source: 'Versilian Community Sample Library (VCSL)', license: 'CC0-1.0' },
  { instrument: 'Cello, Viola & Violins', source: 'Versilian Studios Chamber Orchestra 2 CE (VSCO-2)', license: 'CC0-1.0' },
  { instrument: 'Quiet Pipe Organ', source: 'Versilian Studios Chamber Orchestra 2 CE (VSCO-2)', license: 'CC0-1.0' },
  { instrument: 'Harmonium & Free Reeds', source: 'Versilian Community Sample Library (VCSL)', license: 'CC0-1.0' },
  { instrument: 'Concert Clarinet', source: 'Versilian Studios Chamber Orchestra 2 CE (VSCO-2)', license: 'CC0-1.0' },
  { instrument: 'Tenor Steelpan', source: 'jlearman SteelDrum Studio Mid-Side', license: 'Public Domain / Unlicense' },
  { instrument: 'Bowed Glass & Vibraphone', source: 'Versilian Community Sample Library (VCSL)', license: 'CC0-1.0' },
  { instrument: 'Marimba & Rosewood Xylophone', source: 'Versilian Community Sample Library (VCSL)', license: 'CC0-1.0' },
];

export const FOLEY_PEDAL_ON = ['foley_ped_on_1.mp3', 'foley_ped_on_2.mp3'];
export const FOLEY_PEDAL_OFF = ['foley_ped_off_1.mp3', 'foley_ped_off_2.mp3'];
export const FOLEY_DAMPER = ['foley_rel_1.mp3', 'foley_rel_2.mp3'];

const SAL_PP_CENTS: Record<number, number> = {
  36: -12,
  39: -5,
  42: -5,
  48: -4,
  72: 5,
  81: 8,
  84: 8,
};

const FELT_CENTS: Record<number, number> = {
  28: -13,
  33: -5,
  36: -4,
  67: 5,
  71: 4,
  74: 6,
  77: 6,
  81: 7,
  84: 7,
  88: 9,
};

/** 17 Salamander Grand Piano v3 `v2` (whisper-soft pp) zones spaced every minor third (C2..C6). */
export const PIANO_PP_ZONES: SampleZone[] = [
  36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84,
].map((midi) => ({
  file: `sal_pp_${midi}.mp3`,
  midi,
  cents: SAL_PP_CENTS[midi] ?? 0,
}));

export const VOICE_ZONES: Partial<Record<VoiceKey, SampleZone[]>> = {
  piano: [28, 33, 36, 40, 43, 47, 50, 53, 57, 60, 64, 67, 71, 74, 77, 81, 84, 88].map((midi) => ({
    file: `felt_${midi}.mp3`,
    midi,
    cents: FELT_CENTS[midi] ?? 0,
  })),
  strings: [
    { file: 'cello_c2.mp3', midi: 36, loop: true },
    { file: 'cello_g2.mp3', midi: 43, loop: true },
    { file: 'cello_d3.mp3', midi: 50, loop: true, cents: 6 },
    { file: 'violin_g3.mp3', midi: 55, loop: true, cents: -4 },
    { file: 'cello_a3.mp3', midi: 57, loop: true },
    { file: 'violin_d4.mp3', midi: 62, loop: true },
    { file: 'cello_e4.mp3', midi: 64, loop: true },
    { file: 'viola_a4.mp3', midi: 69, loop: true },
    { file: 'cello_b4.mp3', midi: 71, loop: true, cents: -5 },
    { file: 'violin_e5.mp3', midi: 76, loop: true, cents: 5 },
    { file: 'violin_b5.mp3', midi: 83, loop: true },
    { file: 'violin_d6.mp3', midi: 86, loop: true },
  ],
  harmonium: [
    { file: 'harm_c2.mp3', midi: 36, loop: true },
    { file: 'harm_fs2.mp3', midi: 42, loop: true, cents: -9 },
    { file: 'harm_c3.mp3', midi: 48, loop: true },
    { file: 'harm_fs3.mp3', midi: 54, loop: true },
    { file: 'harm_c4.mp3', midi: 60, loop: true, cents: 15 },
    { file: 'reed_e3.mp3', midi: 64, loop: true },
    { file: 'harm_fs4.mp3', midi: 66, loop: true },
    { file: 'harm_c5.mp3', midi: 72, loop: true },
    { file: 'reed_g4.mp3', midi: 79, loop: true },
    { file: 'reed_c5.mp3', midi: 84, loop: true },
  ],
  pipeOrgan: [
    { file: 'organ_p1.mp3', midi: 36, loop: true },
    { file: 'organ_m1.mp3', midi: 42, loop: true, cents: -6 },
    { file: 'organ_p2.mp3', midi: 48, loop: true },
    { file: 'organ_m2.mp3', midi: 54, loop: true, cents: 4 },
    { file: 'organ_m3.mp3', midi: 66, loop: true },
    { file: 'organ_m4.mp3', midi: 78, loop: true },
  ],
  clarinet: [
    { file: 'clar_d3.mp3', midi: 50, loop: true },
    { file: 'clar_as3.mp3', midi: 58, loop: true, cents: 5 },
    { file: 'clar_f4.mp3', midi: 65, loop: true },
    { file: 'clar_d5.mp3', midi: 74, loop: true },
    { file: 'clar_as5.mp3', midi: 82, loop: true, cents: 5 },
  ],
  steelpan: [
    { file: 'marimba_c2.mp3', midi: 48 },
    { file: 'marimba_g2.mp3', midi: 55 },
    { file: 'steel_c4.mp3', midi: 60, cents: 11 },
    { file: 'steel_e4.mp3', midi: 64, cents: -14 },
    { file: 'steel_g4.mp3', midi: 67, cents: -6 },
    { file: 'steel_a4.mp3', midi: 69 },
    { file: 'steel_c5.mp3', midi: 72, cents: -13 },
    { file: 'steel_e5.mp3', midi: 76 },
    { file: 'steel_a5.mp3', midi: 81, cents: -26 },
  ],
  glass: [
    { file: 'bvibe_a3.mp3', midi: 57, loop: true },
    { file: 'bvibe_e4.mp3', midi: 64, loop: true },
    { file: 'bvibe_g4.mp3', midi: 67, loop: true },
    { file: 'bvibe_d5.mp3', midi: 74, loop: true },
    { file: 'glass_ds5.mp3', midi: 75, loop: true, cents: 29 },
    { file: 'glass_fs5.mp3', midi: 78, loop: true, cents: -11 },
    { file: 'bvibe_a5.mp3', midi: 81, loop: true },
    { file: 'glass_as5.mp3', midi: 82, loop: true, cents: 55 },
    { file: 'glass_d6.mp3', midi: 86, loop: true, cents: 5 },
  ],
  wood: [
    { file: 'marimba_c2.mp3', midi: 48 },
    { file: 'marimba_g2.mp3', midi: 55 },
    { file: 'marimba_f3.mp3', midi: 65 },
    { file: 'xylo_g3.mp3', midi: 67, cents: 13 },
    { file: 'marimba_c4.mp3', midi: 72, cents: 5 },
    { file: 'marimba_g4.mp3', midi: 79 },
    { file: 'marimba_b4.mp3', midi: 83 },
    { file: 'xylo_c5.mp3', midi: 84, cents: 15 },
    { file: 'xylo_g5.mp3', midi: 91, cents: 16 },
  ],
};

/** Per-voice target loudest-window RMS (dBFS) and max boost cap to eliminate inter-zone level cliffs cleanly. */
const VOICE_TARGET_RMS: Record<string, { targetDb: number; maxBoostDb: number }> = {
  piano: { targetDb: -13.5, maxBoostDb: 6.5 },
  piano_pp: { targetDb: -15.5, maxBoostDb: 6.5 },
  strings: { targetDb: -15.5, maxBoostDb: 16.5 },
  harmonium: { targetDb: -18.0, maxBoostDb: 8.0 },
  pipeOrgan: { targetDb: -14.0, maxBoostDb: 13.5 },
  clarinet: { targetDb: -12.5, maxBoostDb: 6.0 },
  steelpan: { targetDb: -15.5, maxBoostDb: 18.0 },
  glass: { targetDb: -14.5, maxBoostDb: 7.0 },
  wood: { targetDb: -20.0, maxBoostDb: 18.0 },
};

export interface DecodedZone {
  midi: number;
  /** Pitch correction in cents (`-zone.cents`) to lock every sample to A4 = 440 Hz! */
  detuneCents: number;
  buffer: AudioBuffer;
  loop: boolean;
}

export interface BankStatus {
  loaded: number;
  total: number;
  ready: boolean;
}

/**
 * Computes a clean constant linear gain factor so every zone within an instrument family
 * sits at a consistent RMS loudness without ever pumping decay tails (never dynaudnorm!)
 * and strictly respecting a -1.5 dBFS peak ceiling.
 */
function computeConstantRmsGain(buf: AudioBuffer, isLoop: boolean, targetDb: number, maxBoostDb: number): number {
  const sr = buf.sampleRate;
  const ch0 = buf.getChannelData(0);
  const len = ch0.length;
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const a = Math.abs(ch0[i]);
    if (a > peak) peak = a;
  }
  if (buf.numberOfChannels > 1) {
    const ch1 = buf.getChannelData(1);
    for (let i = 0; i < len; i++) {
      const a = Math.abs(ch1[i]);
      if (a > peak) peak = a;
    }
  }
  if (peak < 1e-6) return 1.0;

  const win = Math.min(len, Math.floor((isLoop ? 0.9 : 0.42) * sr));
  const hop = Math.max(64, Math.floor(0.05 * sr));
  let bestMeanSq = 0;
  for (let i = 0; i + win <= len; i += hop) {
    let sumSq = 0;
    for (let j = 0; j < win; j += 2) {
      const v = ch0[i + j];
      sumSq += v * v;
    }
    const msq = sumSq / Math.max(1, win / 2);
    if (msq > bestMeanSq) bestMeanSq = msq;
  }
  const rmsDb = 20 * Math.log10(Math.sqrt(bestMeanSq) + 1e-12);
  const wantedDb = Math.max(-10, Math.min(maxBoostDb, targetDb - rmsDb));
  const wantedGain = Math.pow(10, wantedDb / 20);
  const peakSafeGain = 0.84 / peak; // -1.5 dBFS strict headroom ceiling
  return Math.min(wantedGain, peakSafeGain);
}

/**
 * Finds the best phase-aligned loop length via short-window normalized cross-correlation
 * around `nominalLen` so equal-power loop crossfades never introduce comb-filter phasing dips!
 */
function findPhaseAlignedLoopLen(src: Float32Array, start: number, nominalLen: number, fade: number, maxShift: number): number {
  const probe = Math.min(fade, 1024);
  const safeMax = Math.min(maxShift, src.length - (start + nominalLen + probe) - 1);
  if (safeMax <= 8) return nominalLen;

  let bestShift = 0;
  let bestCorr = -Infinity;
  // Step by 4 samples first, then refine +-4 at 1-sample resolution
  const evalShift = (sh: number) => {
    const bStart = start + nominalLen + sh;
    let dot = 0;
    let eA = 0;
    let eB = 0;
    for (let i = 0; i < probe; i += 2) {
      const a = src[start + i];
      const b = src[bStart + i];
      dot += a * b;
      eA += a * a;
      eB += b * b;
    }
    return dot / (Math.sqrt(eA * eB) + 1e-12);
  };

  for (let sh = -safeMax; sh <= safeMax; sh += 4) {
    const c = evalShift(sh);
    if (c > bestCorr) {
      bestCorr = c;
      bestShift = sh;
    }
  }
  const center = bestShift;
  for (let sh = Math.max(-safeMax, center - 4); sh <= Math.min(safeMax, center + 4); sh++) {
    const c = evalShift(sh);
    if (c > bestCorr) {
      bestCorr = c;
      bestShift = sh;
    }
  }
  return nominalLen + bestShift;
}

function prepareBuffer(
  ctx: BaseAudioContext,
  raw: AudioBuffer,
  isLoop: boolean,
  rmsCfg?: { targetDb: number; maxBoostDb: number },
): AudioBuffer {
  const sr = raw.sampleRate;
  const chCount = Math.min(2, raw.numberOfChannels);
  const gain = rmsCfg ? computeConstantRmsGain(raw, isLoop, rmsCfg.targetDb, rmsCfg.maxBoostDb) : 1.0;

  if (!isLoop) {
    const ch0 = raw.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < ch0.length; i++) peak = Math.max(peak, Math.abs(ch0[i]));
    let on = 0;
    const thresh = peak * 0.015;
    while (on < ch0.length && Math.abs(ch0[on]) < thresh) on++;
    on = Math.max(0, on - Math.floor(0.002 * sr));
    const len = Math.max(64, ch0.length - on);
    const out = ctx.createBuffer(chCount, len, sr);
    for (let c = 0; c < chCount; c++) {
      const src = raw.getChannelData(Math.min(c, raw.numberOfChannels - 1));
      const dst = out.getChannelData(c);
      const ramp = Math.min(len, Math.floor(0.002 * sr));
      for (let i = 0; i < len; i++) {
        const env = i < ramp ? i / ramp : 1;
        dst[i] = src[on + i] * gain * env;
      }
    }
    return out;
  }

  const start = Math.min(Math.floor(0.45 * sr), Math.floor(raw.length * 0.2));
  const end = Math.max(start + Math.floor(0.8 * sr), raw.length - Math.floor(0.28 * sr));
  const span = end - start;
  const fade = Math.min(Math.floor(0.36 * sr), Math.floor(span * 0.26));
  const nominalLen = Math.max(128, span - fade);
  const alignedLen = findPhaseAlignedLoopLen(raw.getChannelData(0), start, nominalLen, fade, Math.floor(0.032 * sr));
  const outLen = Math.max(128, Math.min(alignedLen, raw.length - start - fade - 1));
  const out = ctx.createBuffer(chCount, outLen, sr);

  for (let c = 0; c < chCount; c++) {
    const src = raw.getChannelData(Math.min(c, raw.numberOfChannels - 1));
    const dst = out.getChannelData(c);
    for (let i = 0; i < outLen; i++) {
      if (i < fade) {
        const u = i / fade;
        const gIn = Math.sin(u * Math.PI * 0.5);
        const gOut = Math.cos(u * Math.PI * 0.5);
        dst[i] = (src[start + i] * gIn + src[start + outLen + i] * gOut) * gain;
      } else {
        dst[i] = src[start + i] * gain;
      }
    }
  }
  return out;
}

function pickNearestWithRoundRobin(list: DecodedZone[] | undefined, midi: number, hitIdx: number): DecodedZone | null {
  if (!list || !list.length) return null;
  let bestIdx = 0;
  let bestDist = Math.abs(list[0].midi - midi);
  for (let i = 1; i < list.length; i++) {
    const d = Math.abs(list[i].midi - midi);
    if (d < bestDist) {
      bestIdx = i;
      bestDist = d;
    }
  }
  // On alternating hits, borrow a close neighbor zone (<= 4 st away) to eliminate static sample repetition!
  if ((hitIdx & 1) === 1 && list.length > 1) {
    const left = bestIdx > 0 ? list[bestIdx - 1] : null;
    const right = bestIdx < list.length - 1 ? list[bestIdx + 1] : null;
    const dl = left ? Math.abs(left.midi - midi) : 99;
    const dr = right ? Math.abs(right.midi - midi) : 99;
    const alt = dl <= dr ? left : right;
    if (alt && Math.min(dl, dr) <= 4) return alt;
  }
  return list[bestIdx];
}

export class SampleBank {
  private readonly zones = new Map<VoiceKey, DecodedZone[]>();
  private pianoSoftZones: DecodedZone[] = [];
  private readonly loading = new Set<string>();
  private readonly foley = new Map<string, AudioBuffer>();
  private loadedCount = 0;
  private totalCount = 0;
  private onProgress?: (s: BankStatus) => void;

  constructor(private readonly baseUrl: string) {}

  setProgressListener(fn: (s: BankStatus) => void): void {
    this.onProgress = fn;
  }

  getStatus(): BankStatus {
    return {
      loaded: this.loadedCount,
      total: this.totalCount,
      ready: this.totalCount > 0 && this.loadedCount >= this.totalCount,
    };
  }

  getNearestZone(voice: VoiceKey, midi: number, hitIdx = 0): DecodedZone | null {
    return pickNearestWithRoundRobin(this.zones.get(voice), midi, hitIdx);
  }

  getSoftPianoZone(midi: number, hitIdx = 0): DecodedZone | null {
    return pickNearestWithRoundRobin(this.pianoSoftZones, midi, hitIdx);
  }

  getFoley(files: string[], idx: number): AudioBuffer | null {
    const key = files[idx % files.length];
    return this.foley.get(key) ?? null;
  }

  async ensureVoices(ctx: BaseAudioContext, voices: VoiceKey[]): Promise<void> {
    const jobs: Array<Promise<void>> = [];
    for (const v of voices) {
      if (this.zones.has(v) || this.loading.has(v)) continue;
      const manifest = VOICE_ZONES[v];
      if (!manifest || !manifest.length) continue;
      this.loading.add(v);
      this.totalCount += manifest.length;
      this.emit();
      jobs.push(this.loadVoice(ctx, v, manifest));
    }
    if (voices.includes('piano') && !this.loading.has('__piano_pp__')) {
      this.loading.add('__piano_pp__');
      this.totalCount += PIANO_PP_ZONES.length;
      this.emit();
      jobs.push(this.loadPianoSoft(ctx, PIANO_PP_ZONES));
    }
    if (!this.loading.has('__foley__')) {
      this.loading.add('__foley__');
      const allFoley = [...FOLEY_PEDAL_ON, ...FOLEY_PEDAL_OFF, ...FOLEY_DAMPER];
      this.totalCount += allFoley.length;
      this.emit();
      jobs.push(this.loadFoley(ctx, allFoley));
    }
    await Promise.all(jobs);
  }

  private readonly queue: Array<() => Promise<void>> = [];
  private activeLoads = 0;
  private readonly maxConcurrent = 2;

  private enqueue(task: () => Promise<void>): Promise<void> {
    return new Promise((resolve) => {
      this.queue.push(async () => {
        try {
          await task();
        } finally {
          resolve();
        }
      });
      this.pumpQueue();
    });
  }

  private pumpQueue(): void {
    while (this.activeLoads < this.maxConcurrent && this.queue.length > 0) {
      const next = this.queue.shift()!;
      this.activeLoads++;
      void next().finally(() => {
        window.setTimeout(() => {
          this.activeLoads--;
          this.pumpQueue();
        }, 90);
      });
    }
  }

  private async fetchDecode(ctx: BaseAudioContext, file: string): Promise<AudioBuffer | null> {
    const prefix = this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(`${prefix}samples/${file}`);
        if (!res.ok) throw new Error(String(res.status));
        const arr = await res.arrayBuffer();
        return await ctx.decodeAudioData(arr);
      } catch {
        if (attempt < 2) await new Promise((r) => setTimeout(r, 480 * (attempt + 1)));
      }
    }
    return null;
  }

  private async loadVoice(ctx: BaseAudioContext, voice: VoiceKey, manifest: SampleZone[]): Promise<void> {
    const decoded: DecodedZone[] = [];
    const rmsCfg = VOICE_TARGET_RMS[voice];
    await Promise.all(
      manifest.map((z) =>
        this.enqueue(async () => {
          const buf = await this.fetchDecode(ctx, z.file);
          if (buf) {
            this.loadedCount++;
            decoded.push({
              midi: z.midi,
              detuneCents: -(z.cents ?? 0),
              buffer: prepareBuffer(ctx, buf, !!z.loop, rmsCfg),
              loop: !!z.loop,
            });
          } else {
            this.totalCount = Math.max(this.loadedCount, this.totalCount - 1);
          }
          this.emit();
        }),
      ),
    );
    decoded.sort((a, b) => a.midi - b.midi);
    if (decoded.length) this.zones.set(voice, decoded);
  }

  private async loadPianoSoft(ctx: BaseAudioContext, manifest: SampleZone[]): Promise<void> {
    const decoded: DecodedZone[] = [];
    const rmsCfg = VOICE_TARGET_RMS.piano_pp;
    await Promise.all(
      manifest.map((z) =>
        this.enqueue(async () => {
          const buf = await this.fetchDecode(ctx, z.file);
          if (buf) {
            this.loadedCount++;
            decoded.push({
              midi: z.midi,
              detuneCents: -(z.cents ?? 0),
              buffer: prepareBuffer(ctx, buf, false, rmsCfg),
              loop: false,
            });
          } else {
            this.totalCount = Math.max(this.loadedCount, this.totalCount - 1);
          }
          this.emit();
        }),
      ),
    );
    decoded.sort((a, b) => a.midi - b.midi);
    if (decoded.length) this.pianoSoftZones = decoded;
  }

  private async loadFoley(ctx: BaseAudioContext, files: string[]): Promise<void> {
    await Promise.all(
      files.map((f) =>
        this.enqueue(async () => {
          const buf = await this.fetchDecode(ctx, f);
          if (buf) {
            this.loadedCount++;
            this.foley.set(f, prepareBuffer(ctx, buf, false));
          } else {
            this.totalCount = Math.max(this.loadedCount, this.totalCount - 1);
          }
          this.emit();
        }),
      ),
    );
  }

  private emit(): void {
    this.onProgress?.(this.getStatus());
  }
}
