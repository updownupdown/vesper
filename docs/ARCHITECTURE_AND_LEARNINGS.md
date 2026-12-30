# Vesper — Architecture, Deep Learnings & v4 Upgrade Roadmap

This document captures everything learned while designing, building, auditing, and polishing **Vesper** (through commit `be46159`, deployed at `https://updownupdown.github.io/vesper/`), distilled specifically so **Claude Code** can pick up seamlessly without repeating dead ends.

---

## 1. Philosophy & Aesthetic Lineage

Vesper is a phone-first, offline-capable generative neo-classical and ambient acoustic instrument inspired by the soundworlds of **Joep Beving**, **Goldmund**, **Dustin O’Halloran**, **A Winged Victory for the Sullen**, **Max Richter**, **Stars of the Lid**, **Adam Wiltzie**, **Cliff Martinez (*Solaris*)**, **Hammock (*Columbus*)**, **Bing & Ruth**, and **Robyn Miller (*Riven*)** — plus the **continuous spaces between them** on a 2D Topographic Harmonic Atlas.

Core philosophy:
- **Compose from genuine music theory, never scraped chroma averages.** Blending two worlds on the Atlas interpolates `HarmonicDNA` (gravity, leading-tone pull, suspension rate, chromatic mediants, pedal bias, base chord duration, orchestration mix, room space, visual palette) — never raw pitch arrays.
- **Original, unhurried, human-sounding music.** Prioritize long contemplative breathing, real voice-leading counterpoint, organic acoustic imperfections, and zero-interruption live sculpting over dense MIDI arpeggio formulas.
- **Visual storytelling over dashboard clutter.** The nocturnal landscape encodes the active 4-voice voicing, suspensions, cadences, lunar harmonic distance, and live voice energy directly in painterly terrain rather than rows of synth knobs.

---

## 2. Music Theory & Composition Learnings (`src/audio/core/`)

### What Went Wrong Early (and Why It Sounded Formulaic)
1. **Sawtooth cliffs between form sections:** Earlier `arc.ts` specs ended section `A` at `tension = 0.62` and started `A′` at `0.26`, or dropped `B` from `0.86` to `0.40` in a single step. Listeners immediately felt abrupt, unmotivated emotional jumps.
2. **Rushed harmonic rhythm in ambient worlds:** `Low Orbit` originally had `baseSec = 5.2s` and a `0.73×` penultimate acceleration, dropping chords down to `3.79s` — far too fast for *Solaris* / *Stars of the Lid* stasis where a single harmony should bloom for `8–14s`.
3. **Random per-chord pedal coin flips:** Flipping `pedalHeld` via `rnd() < pedalBias` per chord made the bass jump unpredictably instead of holding a serene multi-chord pedal point.
4. **Greedy per-voice voicing:** Assigning upper chord tones one by one without evaluating permutations allowed parallel 5ths/8ves against the bass and awkward soprano leaps.
5. **Naive 4-bar repetition without thematic recall:** Independent phrase beams sounded like disconnected chord loops until we introduced **thematic opening-chord memory** (`A′` and `A″` subtly recall `A`'s opening chord before expanding/resolving) and **asymmetric 5-chord deceptive extensions**.

### What Worked Decisively (Keep & Build On)
- **C¹-Continuous 3D Emotional Arcs (`src/audio/core/arc.ts`):** Every section's `(d0, t0, i0)` connects smoothly from the previous section's `(d1, t1, i1)`, with intra-section cosine easing (`0.5 - 0.5 * Math.cos(u * Math.PI)`).
- **Authentic World Pacing (`src/audio/core/worlds.ts`):** `Low Orbit` (`8.8s`), `Stillwater Haze` (`9.4s`), `Bellows Organ` (`8.2s`), `Cavern Vault` (`8.0s`), `Cathedral Vespers` (`7.8s`), `Tape Clarinet` (`6.8s`), `Midnight Felt` (`6.2s`), `Sunlit Memory` (`6.0s`). Penultimate pickup floor is `0.88×` (never rushed), tonic/pedal pillars stretch `1.08×`, and cadential arrivals breathe `1.36×`.
- **16-Beam Modal-Functional + Common-Tone Grammar (`src/audio/core/grammar.ts`):**
  - Jointly scores functional transitions (`FUNC_MATRIX`), smooth tension tracking (penalizing `|Δtension| > 0.42` mid-phrase), voice-leading distance, **2+ common-tone retention** (especially rewarded in ambient/low-gravity states), stepwise bass motion, anti-ping-pong (`prev2` penalty), explicit cadences (`half`, `deceptive`, `plagal`, `authentic`, `open`), and `CadenceStyle` overrides (`auto`, `open-plagal`, `classical`, `suspended`).
- **6-Permutation Parallel-Free Voice-Leading (`voiceChord` in `grammar.ts`):**
  - Evaluates all 6 permutations of the 3 upper pitch classes against `prevVoicing` while enforcing strict **Lower-Interval Limits** (`tenor >= bass + 12` when `bass < E2`, else `>= max(50, bass + 7)`), penalizing parallel 5ths/8ves with the bass (`+5.5`), rewarding contrary soprano motion (`-1.2`), and supporting interactive **`VoicingStyle`** (`auto`, `open`, `close`, `ethereal`, `drop2`).
- **Non-Recursive $O(S \cdot P^2)$ Viterbi DP Melody (`src/audio/core/motif.ts`):**
  - Zero exponential backtracking risk. Transforms a single 3-note motif cell across form sections (`hint`, `state`, `sequence`, `climax`, `callback`, `fade`), pulls tendency tones (`♭6→5`, `4→3`, `7→8`, `9→8`), places a golden-ratio apex (~64%) with `+42ms` agogic lean, supports 3-against-2 hemiola, and generates an accompanying **Arvo Pärt Tintinnabuli** T-voice.
- **Zero-Interruption Live Morphing (`morphEveningFrom` in `composer.ts`):**
  - Preserves chords `0..curIdx` and their melody notes verbatim (only gently updating `keptChords[keepIdx].voicing` if the user explicitly switched `voicingStyle`), then re-composes `curIdx + 1 .. end` anchored to `curChord` and `curChord.voicing`.
- **Automated Compositional Critic & Regression Tests (`critic.ts`, `core.test.ts`):**
  - Every commit verifies 10 unit assertions across all 8 soundworlds (`cadRate = 100%`, `lilCompliancePct = 100%`, `arcCorr > 0.32`, `vlAvg < 1.4`, `melStepPct >= 68%`, `Low Orbit` duration/smoothness, `morphEveningFrom` preservation, `CadenceStyle` & `VoicingStyle`).

---

## 3. Acoustic Synthesis & Sample Engineering Learnings (`src/audio/engine/`)

### Sample Library & Pitch Verification Traps
We bundle **140 verified permissive audio recordings** in `public/samples/`:
- **18 Osiris Felt Piano (`felt_28..88.mp3`, CC0-1.0)** — warm felt `mf` layer (7.5s decay).
- **17 Salamander Grand Piano v3 `v2` (`sal_pp_36..84.mp3`, CC-BY-3.0 Alexander Holm)** — true AKG C414 close-mic'd whisper-soft `pp` layer spaced every minor third (`C2..C6`, 160 kbps stereo MP3, linear peak normalized to `-3.5 dBFS` with smooth `5.8–6.8s` fade-out).
- **6 VCSL Piano Foley (`foley_ped_on/off/rel`, CC0-1.0)** — pedal down/up & damper felt release.
- **12 Dense VSCO-2 Chamber Strings (`cello_*`, `viola_*`, `violin_*`, CC0-1.0)** — mapped every 2–5 semitones (`<= ±3 st` pitch shift!) to eliminate wood-formant chipmunk/muffled artifacts.
- **10 VCSL Harmonium & Free Reeds**, **6 VSCO-2 Quiet Pipe Organ** (`organ_p1..m4`), **5 VSCO-2 Clarinet**, **9 Steelpan + Marimba hybrid** (marimba below C4 avoids dull -8st downward steelpan stretch), **9 Bowed Vibraphone & Wine Glass**, **9 Marimba & Rosewood Xylophone**.

**Critical traps we hit and solved:**
1. **Never trust sample filenames for MIDI pitch!** Always verify with `ffmpeg` + YIN/autocorrelation:
   - `reed_e3.mp3` actually sounds at `329 Hz` (**MIDI 64**, E4, not E3/52).
   - `viola_c3.mp3` measured `262.5 Hz` (**MIDI 60**, C4).
   - `marimba_c2.mp3` sounds at `131 Hz` (**MIDI 48**, C3) and `xylo_c4.mp3` at `525 Hz` (**MIDI 72**, C5).
2. **Never run `dynaudnorm` on solo piano samples!** Dynamic normalization pumps quiet piano decay tails and ruins acoustic realism. Always measure peak with `ffmpeg -af volumedetect` and apply a pure linear `volume=+XdB` gain + `highpass=f=28` + gentle tail `afade`.
3. **Never burst 60+ MP3 fetches in parallel!** Fetching all voices across all evening stops simultaneously caused 10+ HTTP 403s under local preview / proxy throttling.
   - **Solution (`samples.ts` + `player.ts`):** Stage **active-stop voices first** (`activeVoicesInStop(stop)`), then lazily queue future stops once the active stop finishes, through a **3-worker queue with `35ms` inter-request breather and 3-attempt backoff**. Result: **0 console errors / 0 HTTP 403s**.

### What Made Piano & Ensemble Sound Organic
- **True Multi-Velocity Crossfade + Neighbor-Zone Round-Robin (`voices.ts` + `samples.ts`):**
  - Equal-power cosine/sine crossfade (`vel 0.34..0.74`) blends Salamander `v2` (`pp`) into Osiris Felt (`mf`) so soft inner chords genuinely have soft-hammer acoustic timbre while cantabile apexes bloom open.
  - Alternating hits borrow a neighbor zone (`<= 4 st` away) via `pickNearestWithRoundRobin` to eliminate robotic repeated-sample phasing on piano, steelpan, and wood.
  - Close-mic felt realism: intimacy-mapped wool LPF decay (`startCut → 0.35×` over sustain), wooden keybed thump (`130–290 Hz` 48ms bandpass noise burst), dual-mode soundboard EQ (`155 / 340 Hz` + `-1.8 dB` at `2.65 kHz`), `±1.6 cent` unison micro-detune, realistic pedal lift/re-depress foley, sympathetic string resonance halo, and human hand-roll (`26–54ms`) + micro-rubato.
- **Living In-Chord Motion (`voices.ts` + `player.ts`):**
  - Long sustained voices (`dur >= 4.5s`) get a slow **Organic Breath LFO** (`0.11–0.17 Hz`, independent per-pitch phase) modulating both lowpass cutoff (`±155–240 Hz`) and bow/bellows amplitude (`±9.5%`) on top of a *messa di voce* (`p → mp → p`) envelope.
  - Long chords (`>= 6.2s`) stagger orchestral entrances: cello/bass lands at beat 0, viola swells in at `~26%`, bowed glass enters at `~36%`, and high violin overtones bloom at `~46%` and elide across the next chord change.
- **True Granular Pitch-Shifted Shimmer Cloud (`public/shimmer-worklet.js` + `bus.ts`):**
  - Zero-allocation `AudioWorkletProcessor` using a 3.0s stereo ring buffer and 4 overlapping Hann-windowed grains (2× `+1 octave` @ 190ms + 2× `+5th` @ 230ms with L/R stereo spread), internal `260 Hz` HP + `3500 Hz` LP conditioning, and soft `tanh` feedback (`0.32`).
  - Attaches asynchronously on live `AudioContext` (`bus.attachShimmerWorklet`) and automatically falls back to bandpassed convolution shimmer in `OfflineAudioContext` WAV exports.
- **Steelpan Sculpting:** A `-3.6 dB` peaking notch at `3.1 kHz` + `+2.4 dB` body lift at `420 Hz` + fast rubber-mallet lowpass sweep (`1480..2400 Hz → 460 Hz`) + spacious `0.36s` Solaris ostinato (beats `0, 3, 5` with rests) eliminates tinny/cheap steelpan sheen.
- **Hold / Freeze Harmony (`setHoldActive`):** Freezes `heldSec`, periodically re-blooms overlapping 6.2s living swells + `pp` piano droplets + shimmer clouds every `5.2s` using the *current* live `evening` voicing/mix (so Gravity/Voicing/Voices morph the frozen cloud live!), then resumes seamlessly via `audioOrigin = ctx.currentTime - heldSec`.

---

## 4. Visual, Canvas & UX Learnings (`src/visuals/`, `src/ui/`)

1. **Landscape Glitch Root Causes (All Fixed):**
   - *Silhouettes mutating at stop crossings:* Caused by reading `curStop.flora` for all on-screen landmarks. **Fix:** Look up `stopAtTime(evening, tt)` per landmark's own world timestamp `tt`.
   - *Harsh ridge jumps & Gravity/Loop snaps:* Caused by sampling raw chord voicings directly with zero temporal state. **Fix:** Persistent `LandscapeVisualState` smoothing colors, moon phase, loop/hold alphas, and a 96-sample `ridgeNorm[4]` array across frames + 5-tap Gaussian temporal kernel `[-2.6, -1.3, 0, 1.3, 2.6]`.
   - *Desktop medallion collisions in Close voicing:* Clamping `targetYs` after gap relaxation crushed bottom medallions together. **Fix:** Clamp and shift inside the 14-pass relaxation loop (`minGap = 66px`), and exclude `pool` landmarks within `115px` of `nowX`.
   - *Mobile upcoming chord pill clipping:* Showing 4 chips overflowed on 390px screens. **Fix:** Render 4 chips on desktop, 3 chips on `< 1024px`.
   - *Sky 8-bit banding vs excessive grain:* A pre-baked `128×128` monochrome linen tile at `alpha = 6` (~2.4%) removes banding cleanly while staying velvety smooth.
2. **Layout Hierarchy That Works Best:**
   - **Desktop (`>= 1024px`):** Split-screen with permanent `368–400px` **Topographic Harmonic Atlas sidebar** on the left (Harmonic DNA + Wander Radius docked cleanly below the map so labels never collide!) and full-bleed **Nocturnal Landscape** + floating Theory Companion card on the right.
   - **Mobile (`< 1024px`):** `Land | Atlas` tab switcher, 5-dot energy meter pills on Land, and the 3-curve emotional arc (`Density / Tension / Intimacy`) embedded right inside the mobile Theory card.
   - **Zero-interrupt Sculpting UI:** Bottom-left **Harmonic Gravity** pill opens a floating glass Sculptor popover (`Weightless / Drifting / Yearning / Rooted`, Tonal Pull, Suspensions, Chromatic, Cadence Style, Phrase Length) — every tweak morphs smoothly without resetting playback.

---

## 5. Shipped in v4 (Completed)

All 6 high-impact v4 upgrades have now been implemented, unit-tested (`12/12` Vitest specs), and verified in desktop & mobile browsers:

1. **Stereo Tape Wow & Flutter Bus (`src/audio/engine/bus.ts`):** Dual modulated short L/R delays (`8.5ms` / `9.2ms`) driven by decorrelated `0.31 Hz` / `0.29 Hz` wow LFOs + `4.1 Hz` micro-flutter scaled smoothly by `RoomSpace.tapeWow` inside `updateSpace`.
2. **Live Atlas "Glide-to-Morph" (`glideEveningToSpot` in `composer.ts`, `App.tsx`):** Clicking or dragging on the Topographic Harmonic Atlas while playing or Held preserves `0..curIdx` verbatim and smoothly appends a genuine 2-chord Pivot Modulation Bridge into the new soundworld (updating `prevStructuralRef` + `skipNextSyncRef` atomically so playback never resets!).
3. **Chamber Counter-Melody Call-and-Response (`motif.ts`, `critic.ts`, `player.ts`):** Generates gentle lower-register (`MIDI 52..64`) inverted 2-note motif echoes (`role: 'answer'`) in the second half of contemplative chords (`>= 5.6s`) routed to complementary chamber voices (clarinet/cello answering piano, or soft `pp` piano answering strings), while `critic.ts` evaluates `melStepPct` strictly along `role !== 'answer'`.
4. **Macro-Evening Album Arc & Applied Secondary Dominants (`composer.ts`, `grammar.ts`):** Multi-stop evenings follow a full album arc (`Exposition → Deeper Climax → Intimate Reflective Return` with Proustian opening-chord quote on final callback), and `buildPalette` adds tasteful applied dominants (`V/iv`, `V/♭VI`) when `leadingTone > 0.32` or `chromaticism > 0.42`.
5. **Interactive Landscape Medallion Mixer, PWA Offline Cache & Media Session (`landscape.ts`, `LandView.tsx`, `public/sw.js`, `App.tsx`):** Clicking any circular instrument medallion or mobile pill toggles Mute/Restore in-place (`Shift+Click` Solos/Unsolos), `sw.js` (`vesper-v4`) caches `/samples/*.mp3`, `/shimmer-worklet.js`, and `/icons/` cache-first for offline playback, and `navigator.mediaSession` exposes lock-screen Play/Pause/Next controls.
6. **1:1 Offline WAV Export Parity (`player.ts`):** `renderOfflineWav` automates `bus.updateSpace(st.space, 0.08 + st.startSec)` across every Journey Stop and attaches `shimmer-worklet.js` on `OfflineAudioContext` when supported.

---

## 6. Shipped in v5 (Head-to-Head Audio, Theory & Concept-Art Polish)

Directly addressing objective A/B audio/theory comparison and visual craft feedback (`13/13` Vitest specs, 0 console errors):

1. **99–100% 20-Minute 4-Chord Novelty at a Single Atlas Spot (`grammar.ts`, `composer.ts`, `player.ts`, `App.tsx`):**
   - Root cause of v3's 15% novelty: `composeEvening` built only 1 stop (~3 min) and `tickScheduler` looped back to `t = 0`.
   - **Fix:** `composeEvening` now initializes 3 continuous evolving movements (~8–10 min) at the user's single chosen spot and `VesperPlayer.onNeedMoreMusic` seamlessly invokes `appendNextMovement` ~55s before the end (never looping back to `0:00`). Across movements, Vesper rotates macro-forms (`aaba / period / arch / sentence / ostinato`), takes tasteful relative/circle-of-fifths modal excursions via genuine 2-chord Pivot Bridges while keeping the exact same ensemble & world, and enforces global 4-gram & 3-gram novelty memory (`seen4`, `seen3`) inside beam search — achieving **99–100% unique 4-chord stretches over 21–23 minutes** across all 8 worlds!
2. **Tighter Music Theory & Melody Consonance (`grammar.ts`, `motif.ts`, `composer.ts`):**
   - Added strict `resolvesToRoots` enforcement on applied secondary dominants (`V7/iv → iv`, `V7/♭VI → ♭VI`), accurate dominant-7 symbol formatting, stepwise-only non-chord melody passing/neighbor grammar with minor-2nd clash prevention, consonant counter-melody answers, and a tonic-pedal semitone clash guard (`canHoldTonicPedal`).
3. **Single-Place Harmonic Atlas (`storage.ts`, `AtlasView.tsx`, `App.tsx`):**
   - Defaulted `wanderRadius` to `0` (`vesper.state.v5`) and removed unsolicited multi-stop detour planning and the Wander Radius bar; clicking or dragging anywhere on the Atlas glides smoothly straight to that exact spot and evolves endlessly there.
4. **Concert-Pitch Calibration, Constant-Gain RMS Leveling, Bass Balance & Phase-Aligned Loops (`samples.ts`, `voices.ts`, `bus.ts`, `player.ts`):**
   - **65536-pt Harmonic FFT + Goertzel audit** exposed major baked-in pitch errors (`glass_as5` `+55c`, `glass_ds5` `+29c`, `steel_a5` `-26c`, `xylo_g5` `+16c`, `harm_c4` `+15c`, `steel_e4` `-14c`, `felt_28` `-13c`, `sal_pp_36` `-12c`) AND severe inter-zone RMS cliffs (**27 dB** between `viola_a4` at `-8.9 dB` and `violin_e5` at `-37.1 dB`; **21 dB** between `organ_m2` and `organ_m1`; **32 dB** between `xylo_c5` and `marimba_b4`).
   - **Fix:** Added exact per-zone `cents` correction (`detuneCents = -zone.cents`), tighter ensemble detune (`±2.1c`) & restrained tape wow (`<= ±3c`), automatic constant-gain loudest-window RMS leveling in `prepareBuffer` (with strict `-1.5 dBFS` peak ceiling, zero `dynaudnorm` pumping!), cross-correlation phase-aligned loop splicing to eliminate periodic phasing throbs, tamed deep sub-bass (`triggerSub` `0.094` + `32 Hz` HP + `-2.6 dB @ 115 Hz` low-shelf), and a transparent mastering glue compressor (`-16 dB`, `2.6:1`) in `bus.ts`.
5. **Calm Concept-Art Nocturnal Landscape (`src/visuals/landscape.ts`):**
   - Decoupled the 4 monumental Tuscan countryside hill silhouettes from raw MIDI chord jumps — hills now remain serene and rock-steady (imperceptible slow parallax + subtle `±2.2%` macro breath) with curated hilltop chapel, glowing lantern cottage, weeping willows, cypresses, and moonlit pond.
   - Moved the 4 voice-leading curves to **muted, low-saturation atmospheric ribbons** on the left ~42% of the canvas (warm ivory, pale champagne, muted slate-lavender, soft mist-sage) fading gently into twilight mist.


