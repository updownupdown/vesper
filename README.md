# Vesper

A phone-first, offline-capable generative neo-classical and ambient acoustic instrument built around **real music theory**, **3D emotional arcs**, **hybrid CC0 studio acoustics**, and **nocturnal visual storytelling**.

## Musical Architecture

- **Modal-Functional & Neo-Riemannian Harmonic Grammar (`src/audio/core/grammar.ts`):** Generates clean phrase progressions across 6 modes (`Aeolian`, `Dorian`, `Mixolydian`, `Lydian`, `Major`, `Phrygian`) using beam search over harmonic function (`T / T_EXT / PD / D_MODAL / D_STRONG / MEDIANT / PEDAL`), voice-leading parsimony, Lower-Interval Limits, open-10th left-hand piano spreads, cadential acceleration, mid-chord **4–3 / 9–8 suspensions**, and **2-chord Pivot Modulation bridges** across keys.
- **3D Emotional Arcs & Macro-Form (`src/audio/core/arc.ts`):** Decouples **Density**, **Harmonic Tension**, and **Intimacy** across 5 macro-form archetypes (`A–A′–B–A″`, `Palindromic Arch`, `Period`, `Strophic Ostinato`, `Sentence`), with asymmetric 5-chord deceptive extensions, negative-space breath silence, and an **Adaptive Musical Coda** sleep timer.
- **Single-Cell Thematic Unity & Viterbi DP Melody (`src/audio/core/motif.ts`):** Non-recursive $O(S \cdot P^2)$ phrase-wide dynamic programming with tendency-tone resolution, golden-ratio phrase apex, cantabile piano voicing, and **Arvo Pärt Tintinnabuli** counterpoint.
- **Hybrid CC0 Studio Acoustics (`src/audio/engine/`):** 123 strictly permissive CC0-1.0 / Public Domain studio recordings (Osiris felt piano, VCSL pedal & damper foley, VSCO-2 chamber strings, quiet pipe organ, clarinet, VCSL harmonium, rubber-mallet steelpan, bowed glass, marimba/xylophone) with sympathetic piano string resonance, delayed vibrato bloom, acoustic body-formant EQ, 10-tap stereo Early Reflections, damped cathedral convolution reverb, bandpassed shimmer, and offline lossless 44.1 kHz WAV export.
- **Nocturnal Landscape & Topographic Harmonic Atlas (`src/visuals/`):** Linen-grain nocturnal sky, volumetric lunar harmonic phase & pitch constellation, 4 silhouetted voice-leading hills with glowing suspension arcs & cadence moonbeams, plus a continuous 2D Topographic Harmonic Atlas interpolating `HarmonicDNA` cleanly across 8 soundworlds.

## Development

```bash
npm install
npm test        # Vitest unit & Compositional Critic suite
npm run typecheck
npm run build   # Builds dist/ for GitHub Pages (/vesper/)
```
