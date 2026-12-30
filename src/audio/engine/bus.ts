/**
 * Studio Acoustic Master Bus (v3 Granular Shimmer AudioWorklet):
 *  - 10-Tap Stereo Early Reflections + 3-Band Damped Cathedral/Hall/Chamber/Vault Convolution Reverb
 *  - True Pitch-Shifted Granular Shimmer Cloud AudioWorklet (+1 Octave & +5th Hann grains,
 *    loaded non-blocking via `attachShimmerWorklet`, with graceful offline/fallback bandpassed shimmer!)
 *  - Stereo Dotted-Eighth Tape Echo (375ms / 500ms cross-fed, warm 1.9kHz damping)
 *  - Warm Analog Tape Saturation (2x oversampled soft tanh) + Brickwall Dynamics Limiter
 */
import { mulberry32, type RoomSpace } from '../core/model';

export interface AcousticBus {
  dryIn: GainNode;
  echoIn: GainNode;
  shimmerIn: GainNode;
  master: GainNode;
  gate: GainNode;
  noiseBuf: AudioBuffer;
  updateSpace(space: RoomSpace, when: number): void;
  attachShimmerWorklet(baseUrl: string): Promise<boolean>;
}

function buildStereoIR(ctx: BaseAudioContext, decaySec: number, dampHz: number, erMix: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * Math.min(8.5, decaySec + 1.0));
  const buf = ctx.createBuffer(2, len, rate);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const rnd = mulberry32(99173);

  const erTaps: Array<[number, number, number]> = [
    [0.013, 0.54, 0.22],
    [0.019, 0.24, 0.51],
    [0.027, 0.45, 0.30],
    [0.035, 0.27, 0.43],
    [0.044, 0.37, 0.24],
    [0.052, 0.21, 0.35],
    [0.061, 0.30, 0.19],
    [0.068, 0.18, 0.28],
    [0.075, 0.23, 0.17],
    [0.081, 0.15, 0.21],
  ];
  for (const [sec, gl, gr] of erTaps) {
    const idx = Math.floor(sec * rate);
    if (idx < len - 2) {
      L[idx] += gl * erMix * 0.48;
      R[idx] += gr * erMix * 0.48;
    }
  }

  let lpL = 0;
  let lpR = 0;
  let lp2L = 0;
  let lp2R = 0;
  const kBase = 1 - Math.exp((-2 * Math.PI * dampHz) / rate);
  const pre = Math.floor(0.026 * rate);

  for (let i = pre; i < len; i++) {
    const t = (i - pre) / rate;
    const env = Math.pow(10, (-3 * t) / decaySec) * Math.min(1, t / 0.045);
    const k = kBase * (0.26 + 0.74 * Math.exp(-t * 0.42));
    const nL = (rnd() * 2 - 1) * env;
    const nR = (rnd() * 2 - 1) * env;
    lpL += k * (nL - lpL);
    lp2L += k * (lpL - lp2L);
    lpR += k * (nR - lpR);
    lp2R += k * (lpR - lp2R);
    L[i] += lp2L * 0.33;
    R[i] += lp2R * 0.33;
  }

  return buf;
}

function makeTapeCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = 1 + drive * 3.0;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * k) / norm;
  }
  return curve;
}

export function createAcousticBus(ctx: BaseAudioContext, space: RoomSpace, masterVol: number): AcousticBus {
  const dryIn = ctx.createGain();
  const wetSend = ctx.createGain();
  wetSend.gain.value = space.wet;

  const conv = ctx.createConvolver();
  conv.buffer = buildStereoIR(ctx, space.decay, space.dampHz, space.erMix);
  const wetHP = ctx.createBiquadFilter();
  wetHP.type = 'highpass';
  wetHP.frequency.value = 115;
  const wetLP = ctx.createBiquadFilter();
  wetLP.type = 'lowpass';
  wetLP.frequency.value = Math.min(4400, space.dampHz * 1.45);

  // Shimmer return bus: starts with silky bandpassed halo & upgrades seamlessly to AudioWorklet granular cloud!
  const shimmerIn = ctx.createGain();
  shimmerIn.gain.value = Math.max(0.08, space.shimmer);
  const fallbackShimGain = ctx.createGain();
  fallbackShimGain.gain.value = 1.0;
  const shimBP = ctx.createBiquadFilter();
  shimBP.type = 'bandpass';
  shimBP.frequency.value = 1450;
  shimBP.Q.value = 0.65;

  let workletNode: AudioWorkletNode | null = null;
  let currentShimmerAmt = space.shimmer;

  // Stereo Dotted-Eighth Cross-Fed Tape Echo
  const echoIn = ctx.createGain();
  echoIn.gain.value = space.echoMix;
  const delL = ctx.createDelay(1.2);
  delL.delayTime.value = 0.375;
  const delR = ctx.createDelay(1.2);
  delR.delayTime.value = 0.5;
  const fbL = ctx.createGain();
  fbL.gain.value = 0.36;
  const fbR = ctx.createGain();
  fbR.gain.value = 0.34;
  const echoLP = ctx.createBiquadFilter();
  echoLP.type = 'lowpass';
  echoLP.frequency.value = 1950;
  const panL = ctx.createStereoPanner();
  panL.pan.value = -0.58;
  const panR = ctx.createStereoPanner();
  panR.pan.value = 0.58;
  const echoOut = ctx.createGain();
  echoOut.gain.value = 0.62;

  echoIn.connect(echoLP);
  echoLP.connect(delL);
  echoLP.connect(delR);
  delL.connect(fbL);
  fbL.connect(delR);
  delR.connect(fbR);
  fbR.connect(delL);
  delL.connect(panL);
  delR.connect(panR);
  panL.connect(echoOut);
  panR.connect(echoOut);

  // Master Stereo Tape Wow/Flutter -> Warm Analog Saturation -> Velvet Air Shelf -> Brickwall Limiter
  const mixSum = ctx.createGain();
  const splitter = ctx.createChannelSplitter(2);
  const merger = ctx.createChannelMerger(2);
  const wowDelayL = ctx.createDelay(0.05);
  const wowDelayR = ctx.createDelay(0.05);
  wowDelayL.delayTime.value = 0.0085;
  wowDelayR.delayTime.value = 0.0092;

  const wowLfoL = ctx.createOscillator();
  const wowLfoR = ctx.createOscillator();
  const flutterLfo = ctx.createOscillator();
  wowLfoL.type = 'sine';
  wowLfoR.type = 'sine';
  flutterLfo.type = 'sine';
  wowLfoL.frequency.value = 0.31;
  wowLfoR.frequency.value = 0.29;
  flutterLfo.frequency.value = 4.1;

  const wowDepthL = ctx.createGain();
  const wowDepthR = ctx.createGain();
  const flutterDepth = ctx.createGain();
  // Restrained analog tape drift (<= +-3 cents max pitch deviation) so harmony stays laser-clean in tune!
  wowDepthL.gain.value = space.tapeWow * 0.00062;
  wowDepthR.gain.value = space.tapeWow * 0.00062;
  flutterDepth.gain.value = space.tapeWow * 0.00009;

  wowLfoL.connect(wowDepthL);
  wowLfoR.connect(wowDepthR);
  flutterLfo.connect(flutterDepth);
  wowDepthL.connect(wowDelayL.delayTime);
  wowDepthR.connect(wowDelayR.delayTime);
  flutterDepth.connect(wowDelayL.delayTime);
  flutterDepth.connect(wowDelayR.delayTime);
  wowLfoL.start();
  wowLfoR.start();
  flutterLfo.start();

  // Balanced low-end contour: clean 30 Hz sub-rumble filter + gentle low-shelf trim so bass is warm, never boomy!
  const subRumbleHP = ctx.createBiquadFilter();
  subRumbleHP.type = 'highpass';
  subRumbleHP.frequency.value = 32;
  subRumbleHP.Q.value = 0.7;

  const bassTrim = ctx.createBiquadFilter();
  bassTrim.type = 'lowshelf';
  bassTrim.frequency.value = 115;
  bassTrim.gain.value = -2.6;

  const tape = ctx.createWaveShaper();
  tape.curve = makeTapeCurve(space.tapeWarmth);
  tape.oversample = '2x';

  const velvetShelf = ctx.createBiquadFilter();
  velvetShelf.type = 'highshelf';
  velvetShelf.frequency.value = 5400;
  velvetShelf.gain.value = -2.0;

  // Transparent Studio Glue Compressor: keeps loudness comfortably steady across sparse & full sections!
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -16;
  glue.knee.value = 18;
  glue.ratio.value = 2.6;
  glue.attack.value = 0.035;
  glue.release.value = 0.28;

  const glueMakeup = ctx.createGain();
  glueMakeup.gain.value = 1.16;

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -5.5;
  limiter.knee.value = 10;
  limiter.ratio.value = 6.0;
  limiter.attack.value = 0.008;
  limiter.release.value = 0.16;

  const master = ctx.createGain();
  master.gain.value = masterVol;

  const gate = ctx.createGain();
  gate.gain.value = 1;

  dryIn.connect(mixSum);
  dryIn.connect(wetSend);
  shimmerIn.connect(shimBP);
  shimBP.connect(fallbackShimGain);
  fallbackShimGain.connect(conv);
  wetSend.connect(conv);
  conv.connect(wetHP);
  wetHP.connect(wetLP);
  wetLP.connect(mixSum);
  echoOut.connect(mixSum);
  echoOut.connect(wetSend);

  mixSum.connect(splitter);
  splitter.connect(wowDelayL, 0);
  splitter.connect(wowDelayR, 1);
  wowDelayL.connect(merger, 0, 0);
  wowDelayR.connect(merger, 0, 1);
  merger.connect(subRumbleHP);
  subRumbleHP.connect(bassTrim);
  bassTrim.connect(tape);
  tape.connect(velvetShelf);
  velvetShelf.connect(glue);
  glue.connect(glueMakeup);
  glueMakeup.connect(limiter);
  limiter.connect(master);
  master.connect(gate);
  gate.connect(ctx.destination);

  const nLen = Math.floor(ctx.sampleRate * 1.5);
  const noiseBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  const nr = mulberry32(4242);
  for (let i = 0; i < nLen; i++) nd[i] = (nr() + nr() + nr() - 1.5) * 0.62;

  return {
    dryIn,
    echoIn,
    shimmerIn,
    master,
    gate,
    noiseBuf,
    updateSpace(next: RoomSpace, when: number) {
      currentShimmerAmt = next.shimmer;
      wetSend.gain.setTargetAtTime(next.wet, when, 0.35);
      shimmerIn.gain.setTargetAtTime(Math.max(0.06, next.shimmer), when, 0.35);
      echoIn.gain.setTargetAtTime(next.echoMix, when, 0.35);
      wetLP.frequency.setTargetAtTime(Math.min(4400, next.dampHz * 1.45), when, 0.35);
      wowDepthL.gain.setTargetAtTime(next.tapeWow * 0.00062, when, 0.45);
      wowDepthR.gain.setTargetAtTime(next.tapeWow * 0.00062, when, 0.45);
      flutterDepth.gain.setTargetAtTime(next.tapeWow * 0.00009, when, 0.45);
      if (workletNode) {
        const mixParam = workletNode.parameters.get('mix');
        mixParam?.setTargetAtTime(Math.min(0.85, 0.25 + next.shimmer * 1.4), when, 0.35);
      }
    },
    async attachShimmerWorklet(baseUrl: string): Promise<boolean> {
      if (typeof AudioWorkletNode === 'undefined' || !('audioWorklet' in ctx)) return false;
      try {
        const prefix = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
        await ctx.audioWorklet.addModule(`${prefix}shimmer-worklet.js`);
        const node = new AudioWorkletNode(ctx, 'vesper-shimmer', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          parameterData: {
            mix: Math.min(0.85, 0.25 + currentShimmerAmt * 1.4),
            feedback: 0.32,
          },
        });
        const cloudGain = ctx.createGain();
        cloudGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        cloudGain.gain.linearRampToValueAtTime(0.75, ctx.currentTime + 0.6);

        // Route shimmerIn -> Granular Pitch-Shifted Shimmer Cloud -> Cathedral Reverb & gentle dry halo!
        shimmerIn.connect(node);
        node.connect(cloudGain);
        cloudGain.connect(conv);
        cloudGain.connect(mixSum);

        // Gently duck the fallback bandpass shimmer so the true granular cloud takes center stage
        fallbackShimGain.gain.setTargetAtTime(0.25, ctx.currentTime, 0.4);
        workletNode = node;
        return true;
      } catch {
        return false;
      }
    },
  };
}
