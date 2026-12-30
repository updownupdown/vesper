# CLAUDE.md — Vesper Engineering & Handoff Guide

Read [`docs/ARCHITECTURE_AND_LEARNINGS.md`](./docs/ARCHITECTURE_AND_LEARNINGS.md) before making non-trivial audio, theory, or visual changes. It documents every root-cause bug we solved, sample-pitch verification traps, acoustic realism techniques, and the recommended v4 roadmap.

## Commands & Quality Gate

```bash
npm run typecheck   # tsc --noEmit
npm test            # Vitest music theory, pacing, morphing & WAV suite
npm run build       # tsc --noEmit && vite build (CI deploys dist/ to GitHub Pages /vesper/)
```

Always run `npm run typecheck && npm test && npm run build` before pushing to `main`, and visually verify UI changes at both desktop (`1280×720`) and mobile (`390×844`) viewports with zero console errors.

## Non-Negotiable Architecture Invariants

1. **Keep `src/audio/core/` 100% framework-free and deterministic.**
   - Zero React/DOM/Web Audio imports in `src/audio/core/`. Everything must run cleanly in Node via Vitest (`src/audio/core/core.test.ts`).
   - All randomness must flow through `mulberry32(seed)` so URL hashes (`#x=...&s=...`) reproduce identical compositions.
   - Never relax `core.test.ts` compositional critic assertions (`cadRate === 100`, `lilCompliancePct === 100`, `vlAvg < 1.4`, `melStepPct >= 68`, `Low Orbit` contemplative durations, `morphEveningFrom` prefix preservation).
2. **Never interrupt playback or reset the landscape on live sculpting controls.**
   - Structural edits (Atlas Home, Wander Radius, Seed, Mode Override, Sleep Coda) call `composeEvening` + `player.setEvening(fresh, 0)`.
   - Sculpting edits (Harmonic Gravity, Suspensions, Chromatic Color, Cadence Style, Voicing Style, Phrase Length / Pace, Voice Mix) MUST call `morphEveningFrom(prev, liveTime, opts)` + `player.updateEveningSeamless(morphed)`. Never close `AudioContext` or reset `curSec` on these controls.
   - Toggling **Study Loop** (`setLoopRange`) or **Hold Harmony** (`setHoldActive`) must never tear down `AudioContext` or jump the clock abruptly.
3. **Zero audio crackles & zero idle noise.**
   - Preserve the monotonic `playEpoch` async cancellation guard in `VesperPlayer` (`play()` / `pause()` / `restartAt()`).
   - `pause()` must smoothly fade `bus.gate` to `0.0001` over `~0.32s` and call `ctx.suspend()` afterward so paused state is 100% silent.
   - Keep `SampleBank` paced (`maxConcurrent = 3`, `35ms` breather, 3 retries) and active-stop-first so startup never bursts HTTP 403s.
4. **Permissive audio samples only & pitch-verify every file.**
   - Never bundle copyrighted commercial recordings. Only strictly permissive CC0-1.0, Public Domain, or properly attributed CC-BY-3.0 samples, always credited in `SAMPLE_CREDITS` (`src/audio/engine/samples.ts`).
   - Never trust filenames blindly for MIDI root pitch (e.g. `reed_e3.mp3` is MIDI 64, not 52; `marimba_c2.mp3` is MIDI 48). Verify actual fundamental Hz before mapping zones, and never use `dynaudnorm` on solo piano samples (use linear peak normalization via `volumedetect`).
5. **Visual craft & typography rules.**
   - **No serif fonts anywhere.** Use `'Outfit Variable'` for UI/canvas text and `'JetBrains Mono Variable'` for telemetry. Minimum legible size `12px`.
   - Desktop (`>= 1024px`) renders the persistent **Topographic Harmonic Atlas sidebar on the left** and the **Nocturnal Landscape on the right**; mobile (`< 1024px`) uses `Land | Atlas` tabs with the 3-curve emotional arc inside the Theory card.
   - Landscape rendering (`src/visuals/landscape.ts`) must keep `LandscapeVisualState` smooth exponential lerping, per-timestamp biome lookups (`stopAtTime(evening, tt)`), Gaussian ridge smoothing, and `dpr <= 2`.

## Key File Map

- `src/audio/core/` — `model.ts`, `worlds.ts`, `arc.ts`, `grammar.ts`, `motif.ts`, `critic.ts`, `composer.ts`, `wav.ts`, `core.test.ts`
- `src/audio/engine/` — `samples.ts`, `bus.ts`, `voices.ts`, `player.ts`, `midi.ts`
- `public/shimmer-worklet.js` — Zero-allocation Hann-windowed granular pitch-shifted shimmer (`+1 oct` & `+5th`) `AudioWorkletProcessor`
- `src/visuals/` — `landscape.ts` (nocturnal canvas), `atlas.ts` (topographic cartography)
- `src/state/storage.ts` — URL hash serialization + local "Moments That Moved Me" preference learner
- `src/ui/` — `App.tsx`, `LandView.tsx`, `AtlasView.tsx`, `TuneDrawer.tsx`
