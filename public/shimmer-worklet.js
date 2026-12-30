/**
 * Vesper Granular Pitch-Shifted Shimmer Cloud AudioWorkletProcessor.
 *
 * Zero-allocation real-time DSP:
 *  - 3.0s stereo circular ring buffer
 *  - 4 overlapping Hann-windowed granular read heads:
 *      * Pair A/B: +1 Octave (2.0x pitch ratio, 190ms grains, 50% overlap)
 *      * Pair C/D: +1 Perfect Fifth (1.5x pitch ratio, 230ms grains, 50% overlap, L/R spread)
 *  - Built-in 260 Hz highpass + 3500 Hz warm lowpass damping + gentle 0.32 cloud feedback
 *    so shimmer floats like a silky Stars of the Lid / Hammock cathedral halo with zero hiss!
 */
class VesperShimmerProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'mix', defaultValue: 0.25, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'feedback', defaultValue: 0.32, minValue: 0, maxValue: 0.65, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    const sr = sampleRate || 44100;
    this.bufLen = Math.floor(sr * 3.0);
    this.ringL = new Float32Array(this.bufLen);
    this.ringR = new Float32Array(this.bufLen);
    this.writeIdx = 0;

    // 4 staggered Hann-windowed granular voices: 2x (+1 octave) and 1.5x (+5th)
    const octLen = Math.floor(sr * 0.19);
    const fifthLen = Math.floor(sr * 0.23);
    this.grains = [
      { ratio: 2.0, size: octLen, phase: 0.0, offset: Math.floor(sr * 0.22), panL: 0.85, panR: 0.55, gain: 0.52 },
      { ratio: 2.0, size: octLen, phase: 0.5, offset: Math.floor(sr * 0.34), panL: 0.55, panR: 0.85, gain: 0.52 },
      { ratio: 1.5, size: fifthLen, phase: 0.25, offset: Math.floor(sr * 0.48), panL: 0.90, panR: 0.42, gain: 0.36 },
      { ratio: 1.5, size: fifthLen, phase: 0.75, offset: Math.floor(sr * 0.62), panL: 0.42, panR: 0.90, gain: 0.36 },
    ];

    // 1-pole warm highpass (260 Hz) + velvet lowpass (3500 Hz)
    this.hpK = 1 - Math.exp((-2 * Math.PI * 260) / sr);
    this.lpK = 1 - Math.exp((-2 * Math.PI * 3500) / sr);
    this.hpL = 0;
    this.hpR = 0;
    this.lpL = 0;
    this.lpR = 0;
  }

  readInterp(buf, idx) {
    const len = this.bufLen;
    let p = idx % len;
    if (p < 0) p += len;
    const i0 = p | 0;
    const i1 = i0 + 1 < len ? i0 + 1 : 0;
    const frac = p - i0;
    return buf[i0] + (buf[i1] - buf[i0]) * frac;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || !output.length) return true;

    const outL = output[0];
    const outR = output[1] || output[0];
    const inL = input && input[0] ? input[0] : null;
    const inR = input && input[1] ? input[1] : inL;

    const mix = parameters.mix[0];
    const fb = parameters.feedback[0];
    const len = this.bufLen;
    const grains = this.grains;
    const twoPi = Math.PI * 2;

    for (let i = 0; i < outL.length; i++) {
      const xL = inL ? inL[i] : 0;
      const xR = inR ? inR[i] : 0;

      // Accumulate 4 overlapping Hann-windowed pitch-shifted grains
      let gSumL = 0;
      let gSumR = 0;
      for (let g = 0; g < 4; g++) {
        const gr = grains[g];
        const ph = gr.phase;
        // Raised-cosine Hann window: exact 0.0 at grain edges -> click-free!
        const win = 0.5 * (1 - Math.cos(twoPi * ph));
        // Read pointer advances faster than write pointer -> upward pitch shift
        const delaySamples = gr.offset + (1 - ph * (gr.ratio - 1)) * gr.size;
        const rPos = this.writeIdx - delaySamples;
        const sL = this.readInterp(this.ringL, rPos);
        const sR = this.readInterp(this.ringR, rPos);
        const w = win * gr.gain;
        gSumL += (sL * gr.panL + sR * (1 - gr.panL)) * w;
        gSumR += (sR * gr.panR + sL * (1 - gr.panR)) * w;

        gr.phase = ph + 1 / gr.size;
        if (gr.phase >= 1) gr.phase -= 1;
      }

      // Warm bandpass conditioning inside cloud loop (prevents muddy bass or piercing highs)
      this.hpL += this.hpK * (gSumL - this.hpL);
      this.hpR += this.hpK * (gSumR - this.hpR);
      const bL = gSumL - this.hpL;
      const bR = gSumR - this.hpR;
      this.lpL += this.lpK * (bL - this.lpL);
      this.lpR += this.lpK * (bR - this.lpR);

      // Soft tanh safety clip in feedback path so cloud can never run away
      const wL = xL + Math.tanh(this.lpL * fb);
      const wR = xR + Math.tanh(this.lpR * fb);
      this.ringL[this.writeIdx] = wL;
      this.ringR[this.writeIdx] = wR;
      this.writeIdx = this.writeIdx + 1 < len ? this.writeIdx + 1 : 0;

      outL[i] = this.lpL * mix;
      if (outR !== outL) outR[i] = this.lpR * mix;
    }

    return true;
  }
}

registerProcessor('vesper-shimmer', VesperShimmerProcessor);
