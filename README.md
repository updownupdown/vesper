# Vesper

A phone-first, offline-capable generative neo-classical and ambient acoustic instrument built around **real music theory**, **C¹-continuous 3D emotional arcs**, **multi-velocity CC0/CC-BY studio acoustics**, **AudioWorklet granular shimmer**, and **nocturnal visual storytelling**.

**Live PWA:** https://updownupdown.github.io/vesper/  
**For AI Agents / Claude Code:** Start with [`CLAUDE.md`](./CLAUDE.md) and [`docs/ARCHITECTURE_AND_LEARNINGS.md`](./docs/ARCHITECTURE_AND_LEARNINGS.md) for architecture invariants, acoustic & visual learnings, and the recommended v4 roadmap.

## Musical & Acoustic Architecture

- **Modal-Functional & Neo-Riemannian Harmonic Grammar ([`src/audio/core/grammar.ts`](./src/audio/core/grammar.ts)):** 16-beam progression search across 6 modes (`Aeolian`, `Dorian`, `Mixolydian`, `Lydian`, `Major`, `Phrygian`) with 6-permutation parallel-free Lower-Interval-Limit voice-leading, interactive voicing modes (`Auto`, `Open 10th`, `Close`, `Ethereal`, `Drop-2`), cadence styles (`Auto`, `Open / Plagal`, `Classical`, `Suspended`), mid-chord **4–3 / 9–8 suspensions**, thematic opening-chord recall, and **2-chord Pivot Modulation bridges**.
- **C¹-Continuous 3D Emotional Arcs & Zero-Interruption Live Morphing ([`src/audio/core/arc.ts`](./src/audio/core/arc.ts), [`composer.ts`](./src/audio/core/composer.ts)):** Decouples **Density**, **Tension**, and **Intimacy** across 5 macro-form archetypes with cosine-smoothed phrasing, contemplative ambient durations (`6–9.5s+`), an **Adaptive Musical Coda** sleep timer, and `morphEveningFrom` so Harmonic Gravity, Suspensions, Chromatic Color, Cadence Style, Voicing, and Study Loop morph smoothly without resetting playback.
- **Single-Cell Thematic Unity & Viterbi DP Melody ([`src/audio/core/motif.ts`](./src/audio/core/motif.ts)):** Non-recursive $O(S \cdot P^2)$ phrase-wide dynamic programming with tendency-tone pull, golden-ratio apex with agogic lean, 3-against-2 hemiola, and **Arvo Pärt Tintinnabuli** counterpoint.
- **Multi-Velocity Studio Acoustics & Granular Shimmer ([`src/audio/engine/`](./src/audio/engine/), [`public/shimmer-worklet.js`](./public/shimmer-worklet.js)):** 140 verified permissive recordings (17 **Salamander Grand v3 `pp`**, CC-BY-3.0, equal-power crossfaded into 18 **Osiris Felt `mf`**, CC0-1.0, plus neighbor-zone Round-Robin, VCSL pedal/damper foley, 12 VSCO-2 chamber strings with living Breath LFO & staggered mid-chord swells, pipe organ, clarinet, harmonium, rubber-mallet steelpan, bowed glass, marimba/xylophone), a zero-allocation **AudioWorklet granular pitch-shifted shimmer cloud (`+1 oct` & `+5th`)**, **Hold / Freeze Harmony** performance mode, Web MIDI Out, and lossless 44.1 kHz WAV export.
- **Desktop Split-Screen Atlas & Glitch-Free Nocturnal Landscape ([`src/visuals/`](./src/visuals/)):** Persistent desktop Topographic Harmonic Atlas sidebar alongside a smoothly morphing nocturnal landscape with twilight horizon scattering, cratered lunar phase & pitch constellation, circular frosted instrument medallions, upcoming chord progression preview strip, and mobile 3-curve emotional arc card.

## Development

```bash
npm install
npm run typecheck
npm test        # Vitest music theory, pacing, morphing & Compositional Critic suite
npm run build   # Builds dist/ for GitHub Pages (/vesper/)
```
