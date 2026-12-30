/**
 * 100% CC0-1.0 / Public Domain Studio Sample Bank Manifest & Seamless Loop Loader.
 *
 * Restores previously unused bundled assets:
 *  - Pedal down/up foley (`foley_ped_on_1/2`, `foley_ped_off_1/2`) alongside damper releases
 *  - Quiet Pipe Organ (`organ_p1..m4`) distinct from loud Renaissance Harmonium (`harm_*`)
 *  - Lower Marimba hybrid extension below C4 for Steelpan so notes down to E3 stay warm & crisp
 */
import type { VoiceKey } from '../core/model';

export interface SampleZone {
  file: string;
  midi: number;
  loop?: boolean;
}

export interface SampleCredit {
  instrument: string;
  source: string;
  license: string;
}

export const SAMPLE_CREDITS: SampleCredit[] = [
  { instrument: 'Felt Piano', source: 'Osiris Piano (Versilian Studios & Karoryfer Samples)', license: 'CC0-1.0' },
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

export const VOICE_ZONES: Partial<Record<VoiceKey, SampleZone[]>> = {
  piano: [28, 33, 36, 40, 43, 47, 50, 53, 57, 60, 64, 67, 71, 74, 77, 81, 84, 88].map((midi) => ({
    file: `felt_${midi}.mp3`,
    midi,
  })),
  strings: [
    { file: 'cello_c2.mp3', midi: 36, loop: true },
    { file: 'cello_g2.mp3', midi: 43, loop: true },
    { file: 'cello_d3.mp3', midi: 50, loop: true },
    { file: 'violin_g3.mp3', midi: 55, loop: true },
    { file: 'cello_a3.mp3', midi: 57, loop: true },
    { file: 'violin_d4.mp3', midi: 62, loop: true },
    { file: 'cello_e4.mp3', midi: 64, loop: true },
    { file: 'viola_a4.mp3', midi: 69, loop: true },
    { file: 'cello_b4.mp3', midi: 71, loop: true },
    { file: 'violin_e5.mp3', midi: 76, loop: true },
    { file: 'violin_b5.mp3', midi: 83, loop: true },
    { file: 'violin_d6.mp3', midi: 86, loop: true },
  ],
  harmonium: [
    { file: 'harm_c2.mp3', midi: 36, loop: true },
    { file: 'harm_fs2.mp3', midi: 42, loop: true },
    { file: 'harm_c3.mp3', midi: 48, loop: true },
    { file: 'harm_fs3.mp3', midi: 54, loop: true },
    { file: 'harm_c4.mp3', midi: 60, loop: true },
    { file: 'reed_e3.mp3', midi: 64, loop: true },
    { file: 'harm_fs4.mp3', midi: 66, loop: true },
    { file: 'harm_c5.mp3', midi: 72, loop: true },
    { file: 'reed_g4.mp3', midi: 79, loop: true },
    { file: 'reed_c5.mp3', midi: 84, loop: true },
  ],
  pipeOrgan: [
    { file: 'organ_p1.mp3', midi: 36, loop: true },
    { file: 'organ_m1.mp3', midi: 42, loop: true },
    { file: 'organ_p2.mp3', midi: 48, loop: true },
    { file: 'organ_m2.mp3', midi: 54, loop: true },
    { file: 'organ_m3.mp3', midi: 66, loop: true },
    { file: 'organ_m4.mp3', midi: 78, loop: true },
  ],
  clarinet: [
    { file: 'clar_d3.mp3', midi: 50, loop: true },
    { file: 'clar_as3.mp3', midi: 58, loop: true },
    { file: 'clar_f4.mp3', midi: 65, loop: true },
    { file: 'clar_d5.mp3', midi: 74, loop: true },
    { file: 'clar_as5.mp3', midi: 82, loop: true },
  ],
  steelpan: [
    // Warm marimba lower extension eliminates dull -8 semitone pitch-down below C4!
    { file: 'marimba_c2.mp3', midi: 48 },
    { file: 'marimba_g2.mp3', midi: 55 },
    { file: 'steel_c4.mp3', midi: 60 },
    { file: 'steel_e4.mp3', midi: 64 },
    { file: 'steel_g4.mp3', midi: 67 },
    { file: 'steel_a4.mp3', midi: 69 },
    { file: 'steel_c5.mp3', midi: 72 },
    { file: 'steel_e5.mp3', midi: 76 },
    { file: 'steel_a5.mp3', midi: 81 },
  ],
  glass: [
    { file: 'bvibe_a3.mp3', midi: 57, loop: true },
    { file: 'bvibe_e4.mp3', midi: 64, loop: true },
    { file: 'bvibe_g4.mp3', midi: 67, loop: true },
    { file: 'bvibe_d5.mp3', midi: 74, loop: true },
    { file: 'glass_ds5.mp3', midi: 75, loop: true },
    { file: 'glass_fs5.mp3', midi: 78, loop: true },
    { file: 'bvibe_a5.mp3', midi: 81, loop: true },
    { file: 'glass_as5.mp3', midi: 82, loop: true },
    { file: 'glass_d6.mp3', midi: 86, loop: true },
  ],
  wood: [
    { file: 'marimba_c2.mp3', midi: 48 },
    { file: 'marimba_g2.mp3', midi: 55 },
    { file: 'marimba_f3.mp3', midi: 65 },
    { file: 'xylo_g3.mp3', midi: 67 },
    { file: 'marimba_c4.mp3', midi: 72 },
    { file: 'marimba_g4.mp3', midi: 79 },
    { file: 'marimba_b4.mp3', midi: 83 },
    { file: 'xylo_c5.mp3', midi: 84 },
    { file: 'xylo_g5.mp3', midi: 91 },
  ],
};

export interface DecodedZone {
  midi: number;
  buffer: AudioBuffer;
  loop: boolean;
}

export interface BankStatus {
  loaded: number;
  total: number;
  ready: boolean;
}

/**
 * Turns a sustained recording into a click-free cosine-crossfaded seamless loop
 * while stripping MP3 encoder priming silence from struck recordings.
 */
function prepareBuffer(ctx: BaseAudioContext, raw: AudioBuffer, isLoop: boolean): AudioBuffer {
  const sr = raw.sampleRate;
  const chCount = Math.min(2, raw.numberOfChannels);

  if (!isLoop) {
    // Strip leading MP3 encoder silence (< 2% peak) so strikes land tightly on the beat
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
      dst.set(src.subarray(on, on + len));
      // Micro 2ms fade-in to guarantee zero DC click
      const ramp = Math.min(len, Math.floor(0.002 * sr));
      for (let i = 0; i < ramp; i++) dst[i] *= i / ramp;
    }
    return out;
  }

  // Sustained instrument: extract clean middle sustain [0.45s .. end-0.25s] and equal-power crossfade ends!
  const start = Math.min(Math.floor(0.45 * sr), Math.floor(raw.length * 0.2));
  const end = Math.max(start + Math.floor(0.8 * sr), raw.length - Math.floor(0.25 * sr));
  const span = end - start;
  const fade = Math.min(Math.floor(0.38 * sr), Math.floor(span * 0.28));
  const outLen = Math.max(128, span - fade);
  const out = ctx.createBuffer(chCount, outLen, sr);

  for (let c = 0; c < chCount; c++) {
    const src = raw.getChannelData(Math.min(c, raw.numberOfChannels - 1));
    const dst = out.getChannelData(c);
    for (let i = 0; i < outLen; i++) {
      if (i < fade) {
        const u = i / fade;
        const gIn = Math.sin(u * Math.PI * 0.5);
        const gOut = Math.cos(u * Math.PI * 0.5);
        dst[i] = src[start + i] * gIn + src[start + outLen + i] * gOut;
      } else {
        dst[i] = src[start + i];
      }
    }
  }
  return out;
}

export class SampleBank {
  private readonly zones = new Map<VoiceKey, DecodedZone[]>();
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

  getNearestZone(voice: VoiceKey, midi: number): DecodedZone | null {
    const list = this.zones.get(voice);
    if (!list || !list.length) return null;
    let best = list[0];
    let bestDist = Math.abs(best.midi - midi);
    for (let i = 1; i < list.length; i++) {
      const d = Math.abs(list[i].midi - midi);
      if (d < bestDist) {
        best = list[i];
        bestDist = d;
      }
    }
    return best;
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
  private readonly maxConcurrent = 3;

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
        }, 35);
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
        if (attempt < 2) await new Promise((r) => setTimeout(r, 260 * (attempt + 1)));
      }
    }
    return null;
  }

  private async loadVoice(ctx: BaseAudioContext, voice: VoiceKey, manifest: SampleZone[]): Promise<void> {
    const decoded: DecodedZone[] = [];
    await Promise.all(
      manifest.map((z) =>
        this.enqueue(async () => {
          const buf = await this.fetchDecode(ctx, z.file);
          if (buf) {
            this.loadedCount++;
            decoded.push({ midi: z.midi, buffer: prepareBuffer(ctx, buf, !!z.loop), loop: !!z.loop });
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
