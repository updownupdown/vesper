import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ChevronRight,
  ChevronUp,
  Compass,
  Heart,
  Layers,
  Mountain,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { chordAtTime, composeEvening, glideEveningToSpot, morphEveningFrom, stopAtTime, type ComposeOptions } from '../audio/core/composer';
import {
  keyLabel,
  type CadenceStyle,
  type ComposedChord,
  type ComposedEvening,
  type ModeKey,
  type VoiceKey,
  type VoicingStyle,
} from '../audio/core/model';
import { blendAtlasAt, VOICE_KEYS, VOICE_META } from '../audio/core/worlds';
import type { MidiDeviceInfo } from '../audio/engine/midi';
import { VesperPlayer, type LoopRange } from '../audio/engine/player';
import type { BankStatus } from '../audio/engine/samples';
import {
  buildShareUrl,
  computeTasteBias,
  loadInitialState,
  loadMoments,
  persistState,
  removeMoment,
  saveMoment,
  type LovedMoment,
  type SavedState,
} from '../state/storage';
import { sampleSmoothArc } from '../visuals/landscape';
import { AtlasView } from './AtlasView';
import { LandView } from './LandView';
import { TuneDrawer } from './TuneDrawer';

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

interface GravityPreset {
  id: string;
  label: string;
  gravity: number;
  suspension: number;
  chromatic: number;
  pace: number;
  desc: string;
}

const GRAVITY_PRESETS: GravityPreset[] = [
  {
    id: 'weightless',
    label: 'Weightless',
    gravity: 0.14,
    suspension: 0.72,
    chromatic: 0.34,
    pace: 1.25,
    desc: 'Floating modal stasis, long held pedals & unhurried harmonic clouds.',
  },
  {
    id: 'drifting',
    label: 'Drifting',
    gravity: 0.42,
    suspension: 0.60,
    chromatic: 0.44,
    pace: 1.06,
    desc: 'Gentle nocturnal wander, lush 9ths & soft plagal sighs.',
  },
  {
    id: 'yearning',
    label: 'Yearning',
    gravity: 0.68,
    suspension: 0.74,
    chromatic: 0.56,
    pace: 1.0,
    desc: 'Neo-classical ache with 4–3 suspensions, deceptive turns & rich voice-leading.',
  },
  {
    id: 'rooted',
    label: 'Rooted',
    gravity: 0.92,
    suspension: 0.58,
    chromatic: 0.72,
    pace: 0.94,
    desc: 'Strong tonal gravity, clear authentic cadences & dramatic chromatic mediants.',
  },
];

const VOICING_CYCLE: Array<{ id: VoicingStyle; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'open', label: 'Open 10th' },
  { id: 'close', label: 'Close' },
  { id: 'ethereal', label: 'Ethereal' },
  { id: 'drop2', label: 'Drop-2' },
];

const CADENCE_OPTIONS: Array<{ id: CadenceStyle; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'open-plagal', label: 'Open / Plagal' },
  { id: 'classical', label: 'Classical' },
  { id: 'suspended', label: 'Suspended' },
];

function gravityDescriptor(g: number): GravityPreset {
  if (g < 0.28) return GRAVITY_PRESETS[0];
  if (g < 0.55) return GRAVITY_PRESETS[1];
  if (g < 0.80) return GRAVITY_PRESETS[2];
  return GRAVITY_PRESETS[3];
}

/** Compact SVG 3-Curve Emotional Arc for the Mobile Theory Card. */
function MobileArcGraph({
  evening,
  stopIndex,
  curSec,
}: {
  evening: ComposedEvening;
  stopIndex: number;
  curSec: number;
}) {
  const stop = evening.stops[stopIndex] ?? evening.stops[0];
  const span = Math.max(1, stop.endSec - stop.startSec);
  const w = 260;
  const h = 44;

  const { dPath, tPath, iPath } = useMemo(() => {
    const N = 40;
    const mk = (fn: (c: ComposedChord) => number) => {
      let d = '';
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const t = stop.startSec + u * span;
        const v = sampleSmoothArc(evening, t, fn);
        const x = (u * w).toFixed(1);
        const y = (h - 4 - v * (h - 8)).toFixed(1);
        d += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
      }
      return d;
    };
    return {
      dPath: mk((c) => c.density),
      tPath: mk((c) => c.tension),
      iPath: mk((c) => c.intimacy),
    };
  }, [evening, stop.startSec, span]);

  const nowFrac = Math.max(0, Math.min(1, (curSec - stop.startSec) / span));

  return (
    <div className="mobile-arc-box" aria-hidden="true">
      <div className="mobile-arc-legend">
        <span style={{ color: 'var(--gold)' }}>Density</span>
        <span style={{ color: 'var(--cyan)' }}>Tension</span>
        <span style={{ color: 'var(--lavender)' }}>Intimacy</span>
      </div>
      <svg className="mobile-arc-svg" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        <path d={dPath} fill="none" stroke="rgba(230,198,135,0.85)" strokeWidth="1.6" />
        <path d={tPath} fill="none" stroke="rgba(127,200,214,0.9)" strokeWidth="1.6" />
        <path d={iPath} fill="none" stroke="rgba(196,155,212,0.78)" strokeWidth="1.5" />
        <line
          x1={(nowFrac * w).toFixed(1)}
          y1={0}
          x2={(nowFrac * w).toFixed(1)}
          y2={h}
          stroke="rgba(255,250,240,0.65)"
          strokeWidth="1.2"
          strokeDasharray="2 3"
        />
      </svg>
    </div>
  );
}

export function App() {
  const [state, setState] = useState<SavedState>(() => loadInitialState());
  const [voiceOverrides, setVoiceOverrides] = useState<Partial<Record<VoiceKey, number>>>({});
  const [sleepCoda, setSleepCoda] = useState(false);
  const [mobileView, setMobileView] = useState<'land' | 'atlas'>('land');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [gravityOpen, setGravityOpen] = useState(false);
  const [holdActive, setHoldActive] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.78);
  const [muted, setMuted] = useState(false);
  const [curSec, setCurSec] = useState(0);
  const [bankStatus, setBankStatus] = useState<BankStatus>({ loaded: 0, total: 0, ready: false });
  const [loopRange, setLoopRange] = useState<LoopRange | null>(null);
  const [moments, setMoments] = useState<LovedMoment[]>(() => loadMoments());
  const [midiEnabled, setMidiEnabled] = useState(false);
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const playerRef = useRef<VesperPlayer | null>(null);
  if (!playerRef.current) {
    playerRef.current = new VesperPlayer(import.meta.env.BASE_URL);
  }
  const player = playerRef.current;

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  const tasteBias = useMemo(() => computeTasteBias(moments), [moments]);

  const buildOpts = useCallback(
    (s: SavedState, vo: Partial<Record<VoiceKey, number>>, sc: boolean): ComposeOptions => ({
      homeX: s.homeX,
      homeY: s.homeY,
      wanderRadius: s.wanderRadius,
      seed: s.seed,
      gravityBias: s.gravityBias,
      suspensionBias: s.suspensionBias,
      chromaticBias: s.chromaticBias,
      cadenceStyle: s.cadenceStyle,
      voicingStyle: s.voicingStyle,
      modeOverride: s.modeOverride,
      voiceOverrides: vo,
      paceScale: s.paceScale,
      sleepCoda: sc,
      tasteBias,
    }),
    [tasteBias],
  );

  const [evening, setEvening] = useState<ComposedEvening>(() =>
    composeEvening(buildOpts(state, voiceOverrides, sleepCoda)),
  );
  const eveningRef = useRef(evening);
  eveningRef.current = evening;

  const structuralKey = `${state.homeX}:${state.homeY}:${state.wanderRadius.toFixed(2)}:${state.seed}:${state.modeOverride}:${sleepCoda ? 1 : 0}`;
  const prevStructuralRef = useRef(structuralKey);
  const skipNextSyncRef = useRef(false);

  useEffect(() => {
    player.setEvening(eveningRef.current, 0);
    player.setBankListener(setBankStatus);
    player.onEnded = () => {
      setIsPlaying(false);
      setSleepCoda(false);
      setHoldActive(false);
      showToast('Sleep coda resolved into stillness');
    };
    return () => {
      player.dispose();
    };
  }, [player, showToast]);

  useEffect(() => {
    persistState(state);
  }, [state]);

  // Structural changes compose fresh; Gravity / Cadence / Voicing / Pace / Voices MORPH SEAMLESSLY!
  useEffect(() => {
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    const opts = buildOpts(state, voiceOverrides, sleepCoda);
    if (structuralKey !== prevStructuralRef.current) {
      prevStructuralRef.current = structuralKey;
      const fresh = composeEvening(opts);
      setEvening(fresh);
      setCurSec(0);
      setLoopRange(null);
      setHoldActive(false);
      player.setEvening(fresh, 0);
    } else {
      const liveTime = player.getCurrentTime();
      const morphed = morphEveningFrom(eveningRef.current, liveTime, opts);
      setEvening(morphed);
      player.updateEveningSeamless(morphed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    structuralKey,
    state.gravityBias,
    state.suspensionBias,
    state.chromaticBias,
    state.cadenceStyle,
    state.voicingStyle,
    state.paceScale,
    voiceOverrides,
    tasteBias,
  ]);

  useEffect(() => {
    player.setVolume(volume, muted);
  }, [volume, muted, player]);

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setCurSec(player.getCurrentTime());
    }, 220);
    return () => window.clearInterval(id);
  }, [isPlaying, player]);

  const togglePlay = useCallback(async () => {
    if (player.isPlaying) {
      await player.pause();
      setIsPlaying(false);
    } else {
      await player.play();
      setIsPlaying(true);
    }
  }, [player]);

  const handleToggleHold = useCallback(() => {
    setHoldActive((prev) => {
      const next = !prev;
      if (next) setLoopRange(null);
      player.setHoldActive(next);
      showToast(next ? 'Holding harmony — morph Gravity or Voicing freely' : 'Released hold — resuming evening');
      return next;
    });
  }, [player, showToast]);

  const handleCycleVoicing = useCallback(() => {
    setState((s) => {
      const idx = VOICING_CYCLE.findIndex((v) => v.id === s.voicingStyle);
      const next = VOICING_CYCLE[(idx + 1) % VOICING_CYCLE.length];
      showToast(`Chord voicing: ${next.label}`);
      return { ...s, voicingStyle: next.id };
    });
  }, [showToast]);

  // Keyboard shortcuts: Space (Play/Pause), H (Hold Harmony), Escape (close overlays)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        handleToggleHold();
      } else if (e.code === 'Escape') {
        setGravityOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, handleToggleHold]);

  const handleSeek = useCallback(
    (sec: number) => {
      setCurSec(sec);
      player.seek(sec);
    },
    [player],
  );

  const activeChord = useMemo(() => chordAtTime(evening, curSec), [evening, curSec]);
  const activeStop = useMemo(() => stopAtTime(evening, curSec), [evening, curSec]);
  const activeSections = useMemo(
    () => evening.sections.filter((s) => s.stopIndex === activeStop.index),
    [evening.sections, activeStop.index],
  );

  // Upcoming chords approaching the playhead (4 on desktop, 3 on narrow phones so zero pill clipping!)
  const upcomingChords = useMemo(() => {
    if (!activeChord) return [];
    const start = activeChord.index;
    return evening.chords.slice(start, start + (isDesktop ? 4 : 3));
  }, [evening.chords, activeChord, isDesktop]);

  const handleToggleLoopChord = useCallback(
    (c: ComposedChord, forceRelease = false) => {
      if (loopRange && (forceRelease || (c.at >= loopRange.startSec - 0.2 && c.at <= loopRange.endSec + 0.2))) {
        setLoopRange(null);
        player.setLoopRange(null);
        showToast('Released loop — continuing evening');
        return;
      }
      if (holdActive) {
        setHoldActive(false);
        player.setHoldActive(false);
      }
      const prev = evening.chords[Math.max(0, c.index - 1)];
      const next = evening.chords[Math.min(evening.chords.length - 1, c.index + 1)];
      const range: LoopRange = {
        startSec: prev.at,
        endSec: next.at + next.dur,
        label: `${prev.symbol} → ${c.symbol}`,
      };
      setLoopRange(range);
      player.setLoopRange(range);
      showToast(`Looping smoothly: ${range.label}`);
    },
    [evening.chords, holdActive, loopRange, player, showToast],
  );

  const handleHeartMoment = useCallback(() => {
    if (!activeChord) return;
    const item: LovedMoment = {
      id: `${state.seed}-${activeChord.index}`,
      savedAt: Date.now(),
      title: activeStop.title,
      chordSymbol: activeChord.symbol,
      tag: activeChord.tag,
      homeX: state.homeX,
      homeY: state.homeY,
      seed: state.seed,
      gravity: activeStop.dna.gravity,
      chromaticism: activeStop.dna.chromaticism,
      suspensionRate: activeStop.dna.suspensionRate,
    };
    setMoments(saveMoment(item));
    showToast(`Saved moment: ${activeChord.symbol} (${activeChord.tag})`);
  }, [activeChord, activeStop, state, showToast]);

  const handleExportWav = useCallback(async () => {
    setExporting(true);
    try {
      const blob = await player.renderOfflineWav(evening);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vesper-${activeStop.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-seed${state.seed}.wav`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast('Exported lossless 44.1 kHz stereo WAV');
    } finally {
      setExporting(false);
    }
  }, [player, evening, activeStop.title, state.seed, showToast]);

  const handleShareUrl = useCallback(async () => {
    const url = buildShareUrl(state);
    try {
      window.history.replaceState(null, '', url);
      await navigator.clipboard.writeText(url);
      showToast('Copied shareable composition link');
    } catch {
      showToast('Updated URL hash with this seed');
    }
  }, [state, showToast]);

  const handleToggleMidi = useCallback(async () => {
    if (!midiEnabled) {
      const list = await player.midi.connect();
      setMidiDevices(list);
      player.midi.enabled = true;
      setMidiEnabled(true);
      showToast(list.length ? `MIDI Out connected (${list[0].name})` : 'MIDI enabled (no ports detected)');
    } else {
      player.midi.enabled = false;
      player.midi.allNotesOff();
      setMidiEnabled(false);
      showToast('MIDI Out disabled');
    }
  }, [midiEnabled, player, showToast]);

  const applyGravityPreset = useCallback((p: GravityPreset) => {
    setState((s) => ({
      ...s,
      gravityBias: p.gravity,
      suspensionBias: p.suspension,
      chromaticBias: p.chromatic,
      paceScale: p.pace,
    }));
  }, []);

  // Interactive Medallion Mixer: Click toggles Mute/Restore, Shift+Click Solos/Unsolos!
  const mutedVoices = useMemo(() => {
    const s = new Set<VoiceKey>();
    for (const k of VOICE_KEYS) {
      if (voiceOverrides[k] === 0) s.add(k);
    }
    return s;
  }, [voiceOverrides]);

  const handleToggleMedallionVoice = useCallback(
    (vk: VoiceKey, solo: boolean) => {
      const label = VOICE_META[vk].short;
      if (solo) {
        const othersMuted = VOICE_KEYS.filter((k) => k !== vk && activeStop.mix[k] > 0.08).every(
          (k) => voiceOverrides[k] === 0,
        );
        if (othersMuted) {
          setVoiceOverrides({});
          showToast('Restored full ensemble');
        } else {
          const next: Partial<Record<VoiceKey, number>> = {};
          for (const k of VOICE_KEYS) next[k] = k === vk ? Math.max(0.75, activeStop.mix[k]) : 0;
          setVoiceOverrides(next);
          showToast(`Soloed ${label}`);
        }
        return;
      }
      setVoiceOverrides((prev) => {
        const next = { ...prev };
        if (prev[vk] === 0) {
          delete next[vk];
          showToast(`Restored ${label}`);
        } else {
          next[vk] = 0;
          showToast(`Muted ${label} (click again to restore)`);
        }
        return next;
      });
    },
    [activeStop.mix, voiceOverrides, showToast],
  );

  // Live Atlas Glide-to-Morph: while playing or holding, bridges via a real 2-chord Pivot Modulation instead of resetting!
  const handleSelectAtlasHome = useCallback(
    (x: number, y: number) => {
      setSleepCoda(false);
      setVoiceOverrides({});
      const liveTime = player.getCurrentTime();
      if ((isPlaying || holdActive) && liveTime > 0.25) {
        const nextState: SavedState = { ...state, homeX: x, homeY: y };
        const nextStructural = `${x}:${y}:${nextState.wanderRadius.toFixed(2)}:${nextState.seed}:${nextState.modeOverride}:0`;
        prevStructuralRef.current = nextStructural;
        skipNextSyncRef.current = true;
        const opts = buildOpts(nextState, {}, false);
        const glided = glideEveningToSpot(eveningRef.current, liveTime, x, y, opts);
        setEvening(glided);
        player.updateEveningSeamless(glided);
        setState(nextState);
        const dest = blendAtlasAt(x, y);
        showToast(`Gliding via Pivot Bridge → ${dest.title}`);
        return;
      }
      setState((s) => ({ ...s, homeX: x, homeY: y }));
    },
    [buildOpts, holdActive, isPlaying, player, showToast, state],
  );

  // Native Media Session API (phone lock-screen & headphone Play/Pause/Next controls)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      const keyStr = activeChord ? keyLabel(activeChord.tonic, activeChord.modeKey) : '';
      ms.metadata = new MediaMetadata({
        title: activeStop.title,
        artist: 'Vesper',
        album: keyStr ? `${keyStr} · Seed #${state.seed}` : `Seed #${state.seed}`,
        artwork: [{ src: `${import.meta.env.BASE_URL}icons/vesper.svg`, sizes: '512x512', type: 'image/svg+xml' }],
      });
      ms.playbackState = isPlaying ? 'playing' : 'paused';
      ms.setActionHandler('play', () => void togglePlay());
      ms.setActionHandler('pause', () => void togglePlay());
      ms.setActionHandler('nexttrack', () => {
        setSleepCoda(false);
        setState((s) => ({ ...s, seed: 1000 + Math.floor(Math.random() * 8999) }));
      });
    } catch {
      // Ignore unsupported MediaSession metadata fields
    }
  }, [activeStop.title, activeChord, state.seed, isPlaying, togglePlay]);

  const gravDesc = gravityDescriptor(state.gravityBias);
  const voicingLabel = VOICING_CYCLE.find((v) => v.id === state.voicingStyle)?.label ?? 'Auto';
  const showLand = isDesktop || mobileView === 'land';
  const showAtlasFull = !isDesktop && mobileView === 'atlas';

  return (
    <div className="app-shell">
      <div className="workspace-split">
        {/* Desktop Persistent Left Sidebar: Topographic Harmonic Atlas */}
        {isDesktop && (
          <aside className="atlas-sidebar" aria-label="Topographic Harmonic Atlas sidebar">
            <div className="sidebar-header">
              <div className="sidebar-brand">
                <span className="brand-name">vesper</span>
                <span className="sidebar-kicker">Harmonic Atlas</span>
              </div>
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                #{state.seed}
              </span>
            </div>
            <AtlasView
              evening={evening}
              homeX={state.homeX}
              homeY={state.homeY}
              wanderRadius={state.wanderRadius}
              activeStopIdx={activeStop.index}
              isPlaying={isPlaying}
              layout="sidebar"
              onSelectHome={handleSelectAtlasHome}
              onWanderChange={(r) => {
                setSleepCoda(false);
                setState((s) => ({ ...s, wanderRadius: r }));
              }}
            />
          </aside>
        )}

        {/* Right Primary Stage (Desktop Land, OR Mobile Land/Atlas) */}
        <main className="stage-wrap">
          <header className="top-bar">
            <div className="brand-pill">
              {!isDesktop && <span className="brand-name">vesper</span>}
              <span className={isDesktop ? 'brand-name' : 'brand-meta'} style={isDesktop ? { fontSize: 13.5, fontWeight: 500 } : undefined}>
                {activeStop.title}
              </span>
              <span className="brand-meta mono" style={{ color: 'var(--gold)' }}>
                {activeChord ? keyLabel(activeChord.tonic, activeChord.modeKey) : ''}
              </span>
            </div>

            <div className="top-actions">
              {!isDesktop && (
                <div className="view-tabs" role="tablist" aria-label="Workspace view">
                  <button
                    role="tab"
                    aria-selected={mobileView === 'land'}
                    className={`view-tab ${mobileView === 'land' ? 'active' : ''}`}
                    onClick={() => setMobileView('land')}
                  >
                    <Mountain size={14} /> Land
                  </button>
                  <button
                    role="tab"
                    aria-selected={mobileView === 'atlas'}
                    className={`view-tab ${mobileView === 'atlas' ? 'active' : ''}`}
                    onClick={() => setMobileView('atlas')}
                  >
                    <Compass size={14} /> Atlas
                  </button>
                </div>
              )}

              <button
                className="icon-pill"
                onClick={() => {
                  setSleepCoda(false);
                  setState((s) => ({ ...s, seed: 1000 + Math.floor(Math.random() * 8999) }));
                  showToast('Composed a fresh original evening');
                }}
                title="Compose a new seed from scratch"
                aria-label="Compose new seed"
              >
                <Shuffle size={14} />
                <span className="brand-meta">New</span>
              </button>

              <button
                className={`icon-pill ${drawerOpen ? 'active' : ''}`}
                onClick={() => setDrawerOpen(true)}
                aria-label="Open Studio & Theory drawer"
              >
                <SlidersHorizontal size={14} />
                <span>Studio</span>
              </button>
            </div>
          </header>

          {/* Live Upcoming Chord Progression Preview Strip (gliding toward playhead!) */}
          {showLand && upcomingChords.length > 0 && (
            <nav className="upcoming-rail" aria-label="Upcoming chord progression preview">
              {upcomingChords.map((ch, idx) => {
                const isNow = idx === 0;
                const dotColor = ch.isPivot
                  ? 'var(--lavender)'
                  : ch.suspension
                    ? 'var(--cyan)'
                    : ch.isArrival
                      ? 'var(--gold)'
                      : 'rgba(242,237,228,0.42)';
                return (
                  <span key={ch.index} className="upcoming-item-wrap">
                    {idx > 0 && <ChevronRight size={12} style={{ color: 'var(--text-muted)', opacity: 0.55 }} />}
                    <button
                      className={`upcoming-chip ${isNow ? 'now' : ''}`}
                      onClick={() => handleSeek(ch.at + 0.02)}
                      title={`${ch.symbol} (${ch.roman}) — ${ch.tag} · ${ch.dur.toFixed(1)}s`}
                    >
                      <span className="upcoming-dot" style={{ background: dotColor }} />
                      <span>{ch.symbol}</span>
                    </button>
                  </span>
                );
              })}
            </nav>
          )}

          {showLand && (
            <div className="land-stage-col">
              <div className="land-canvas-slot">
                <LandView
                  evening={evening}
                  getTime={() => player.getCurrentTime()}
                  getVoiceLevels={() => player.getVoiceLevels()}
                  loopRange={loopRange}
                  holdActive={holdActive}
                  gravityBias={state.gravityBias}
                  mutedVoices={mutedVoices}
                  onSeek={handleSeek}
                  onToggleVoice={handleToggleMedallionVoice}
                />
              </div>

              {activeChord && (
                <section className="whisper-wrap" aria-label="Active harmonic theory narrative">
                  <div className="whisper-card">
                    <div className="whisper-main">
                      <div className="whisper-top">
                        <span className="chord-sym">{activeChord.symbol}</span>
                        <span className="chord-roman mono">{activeChord.roman}</span>
                        <span
                          className={`chord-badge ${
                            activeChord.isPivot ? 'pivot' : activeChord.suspension ? 'sus' : ''
                          }`}
                        >
                          {activeChord.tag}
                        </span>
                        <button
                          className={`choice-pill ${holdActive ? 'active' : ''}`}
                          onClick={handleToggleHold}
                          title="Hold / freeze this chord indefinitely (H)"
                          style={{ padding: '2px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Anchor size={11} />
                          {holdActive ? 'Held' : 'Hold'}
                        </button>
                        <button
                          className={`choice-pill ${loopRange ? 'active' : ''}`}
                          onClick={() => handleToggleLoopChord(activeChord, true)}
                          title="Smoothly loop this harmonic transition without interrupting audio"
                          style={{ padding: '2px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Repeat size={11} />
                          {loopRange ? 'Looping' : 'Study'}
                        </button>
                        <button
                          className={`choice-pill ${state.voicingStyle !== 'auto' ? 'active' : ''}`}
                          onClick={handleCycleVoicing}
                          title="Cycle live chord voicing spread (Auto / Open 10th / Close / Ethereal / Drop-2)"
                          style={{ padding: '2px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Layers size={11} />
                          {voicingLabel}
                        </button>
                      </div>
                      <p className="whisper-why">{activeChord.why}</p>
                    </div>

                    {!isDesktop && (
                      <MobileArcGraph evening={evening} stopIndex={activeStop.index} curSec={curSec} />
                    )}

                    <div className="form-track" aria-label="Musical form sections">
                      {activeSections.map((sec) => {
                        const isNow = activeChord.sectionKey === sec.key;
                        return (
                          <button
                            key={sec.key}
                            className={`form-dot-btn ${isNow ? 'active' : ''}`}
                            onClick={() => handleSeek(sec.start + 0.02)}
                          >
                            <span className="form-dot" />
                            <span>{sec.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}

          {showAtlasFull && (
            <AtlasView
              evening={evening}
              homeX={state.homeX}
              homeY={state.homeY}
              wanderRadius={state.wanderRadius}
              activeStopIdx={activeStop.index}
              isPlaying={isPlaying}
              layout="full"
              onSelectHome={handleSelectAtlasHome}
              onWanderChange={(r) => {
                setSleepCoda(false);
                setState((s) => ({ ...s, wanderRadius: r }));
              }}
            />
          )}
        </main>
      </div>

      {/* Expanded Harmonic Gravity Sculptor Popover (Morphs Live Without Interrupting Audio!) */}
      {gravityOpen && (
        <div className="gravity-popover" role="dialog" aria-label="Harmonic Gravity sculptor">
          <div className="gravity-pop-head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13.5 }}>
              <Sparkles size={14} style={{ color: 'var(--gold)' }} />
              Harmonic Gravity
            </span>
            <span className="mono" style={{ fontSize: 12, color: 'var(--gold)' }}>
              {gravDesc.label} · {Math.round(state.gravityBias * 100)}%
            </span>
          </div>
          <p className="gravity-pop-desc">{gravDesc.desc}</p>

          <div className="gravity-presets">
            {GRAVITY_PRESETS.map((p) => {
              const active = gravDesc.id === p.id;
              return (
                <button
                  key={p.id}
                  className={`choice-pill ${active ? 'active' : ''}`}
                  onClick={() => applyGravityPreset(p)}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="gravity-slider-row">
            <span>Tonal Pull</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(state.gravityBias * 100)}
              onChange={(e) => setState((s) => ({ ...s, gravityBias: Number(e.target.value) / 100 }))}
              className="vesper-slider"
              aria-label="Harmonic tonal pull"
            />
            <span className="mono">{Math.round(state.gravityBias * 100)}%</span>
          </div>

          <div className="gravity-slider-row">
            <span style={{ color: 'var(--cyan)' }}>Suspensions</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(state.suspensionBias * 100)}
              onChange={(e) => setState((s) => ({ ...s, suspensionBias: Number(e.target.value) / 100 }))}
              className="vesper-slider"
              aria-label="Suspension ache amount"
            />
            <span className="mono">{Math.round(state.suspensionBias * 100)}%</span>
          </div>

          <div className="gravity-slider-row">
            <span style={{ color: 'var(--lavender)' }}>Chromatic</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(state.chromaticBias * 100)}
              onChange={(e) => setState((s) => ({ ...s, chromaticBias: Number(e.target.value) / 100 }))}
              className="vesper-slider"
              aria-label="Chromatic mediant color"
            />
            <span className="mono">{Math.round(state.chromaticBias * 100)}%</span>
          </div>

          {/* Cadence Style selector */}
          <div className="gravity-sub-block">
            <span className="gravity-sub-label">Cadence Style</span>
            <div className="gravity-pill-row">
              {CADENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  className={`choice-pill ${state.cadenceStyle === opt.id ? 'active' : ''}`}
                  onClick={() => setState((s) => ({ ...s, cadenceStyle: opt.id }))}
                  style={{ padding: '4px 9px' }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Phrase Length / Harmonic Breath selector */}
          <div className="gravity-sub-block">
            <span className="gravity-sub-label">Phrase Length</span>
            <div className="gravity-pill-row">
              {[
                { label: 'Glacial (11s+)', val: 1.38 },
                { label: 'Meditative', val: 1.0 },
                { label: 'Lyrical (5s)', val: 0.76 },
              ].map((b) => (
                <button
                  key={b.label}
                  className={`choice-pill ${Math.abs(state.paceScale - b.val) < 0.08 ? 'active' : ''}`}
                  onClick={() => setState((s) => ({ ...s, paceScale: b.val }))}
                  style={{ padding: '4px 9px' }}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Calm Bottom Transport Dock */}
      <footer className="transport-dock">
        <div className="dock-left">
          <button
            className={`gravity-trigger ${gravityOpen ? 'active' : ''}`}
            onClick={() => setGravityOpen((o) => !o)}
            aria-expanded={gravityOpen}
            title="Expand Harmonic Gravity sculptor (morphs smoothly in place)"
          >
            <Sparkles size={13} style={{ color: 'var(--gold)' }} />
            <span className="gravity-trigger-title">Harmonic Gravity</span>
            <span className="mono gravity-word">{gravDesc.label}</span>
            <ChevronUp size={13} style={{ transform: gravityOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />
          </button>

          {isDesktop && (
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(state.gravityBias * 100)}
              onChange={(e) => setState((s) => ({ ...s, gravityBias: Number(e.target.value) / 100 }))}
              className="vesper-slider"
              style={{ width: 92 }}
              aria-label="Quick harmonic gravity"
            />
          )}
        </div>

        <div className="dock-center">
          <button
            className="icon-pill"
            onClick={handleHeartMoment}
            title="Save this moment's Harmonic DNA (Moments That Moved Me)"
            aria-label="Save favorite moment"
          >
            <Heart size={15} />
          </button>

          <button
            className="play-btn"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Pause playback' : 'Start playback'}
          >
            {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />}
          </button>

          <span className="mono dock-clock" style={{ fontSize: 12, color: holdActive ? 'var(--gold)' : 'var(--text-muted)' }}>
            {holdActive ? 'HELD' : fmtClock(curSec)}
            {!holdActive && <span className="dock-total"> / {fmtClock(evening.totalSec)}</span>}
          </span>
        </div>

        <div className="dock-right">
          <button
            className="icon-pill"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={muted ? 0 : Math.round(volume * 100)}
            onChange={(e) => {
              const v = Number(e.target.value) / 100;
              setVolume(v);
              if (v > 0 && muted) setMuted(false);
            }}
            className="vesper-slider vol-slider-desktop"
            style={{ width: 96 }}
            aria-label="Master volume"
          />
        </div>
      </footer>

      <TuneDrawer
        open={drawerOpen}
        evening={evening}
        activeChord={activeChord}
        activeMix={activeStop.mix}
        voiceOverrides={voiceOverrides}
        modeOverride={state.modeOverride}
        paceScale={state.paceScale}
        bankStatus={bankStatus}
        loopRange={loopRange}
        moments={moments}
        midiSupported={player.midi.supported}
        midiEnabled={midiEnabled}
        midiDevices={midiDevices}
        exporting={exporting}
        onClose={() => setDrawerOpen(false)}
        onVoiceChange={(vk, val) => setVoiceOverrides((prev) => ({ ...prev, [vk]: val }))}
        onResetVoices={() => setVoiceOverrides({})}
        onModeChange={(m: ModeKey | 'auto') => setState((s) => ({ ...s, modeOverride: m }))}
        onPaceChange={(p) => setState((s) => ({ ...s, paceScale: p }))}
        onSeekChord={(c) => handleSeek(c.at + 0.02)}
        onToggleLoopChord={handleToggleLoopChord}
        onTriggerSleepCoda={() => {
          setSleepCoda(true);
          setDrawerOpen(false);
          if (!isPlaying) void togglePlay();
          showToast('Composing musical sleep coda…');
        }}
        onExportWav={() => void handleExportWav()}
        onShareUrl={() => void handleShareUrl()}
        onToggleMidi={() => void handleToggleMidi()}
        onSelectMidi={(id) => player.midi.select(id)}
        onLoadMoment={(m) => {
          setSleepCoda(false);
          setState((s) => ({ ...s, homeX: m.homeX, homeY: m.homeY, seed: m.seed }));
          setDrawerOpen(false);
          showToast(`Loaded moment: ${m.title}`);
        }}
        onDeleteMoment={(id) => setMoments(removeMoment(id))}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
