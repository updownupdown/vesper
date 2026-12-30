import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Heart,
  Mountain,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { chordAtTime, composeEvening, stopAtTime } from '../audio/core/composer';
import { keyLabel, type ComposedChord, type ModeKey, type VoiceKey } from '../audio/core/model';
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
import { AtlasView } from './AtlasView';
import { LandView } from './LandView';
import { TuneDrawer } from './TuneDrawer';

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function App() {
  const [state, setState] = useState<SavedState>(() => loadInitialState());
  const [voiceOverrides, setVoiceOverrides] = useState<Partial<Record<VoiceKey, number>>>({});
  const [sleepCoda, setSleepCoda] = useState(false);
  const [view, setView] = useState<'land' | 'atlas'>('land');
  const [drawerOpen, setDrawerOpen] = useState(false);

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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  const tasteBias = useMemo(() => computeTasteBias(moments), [moments]);

  // Deterministically compose the complete Evening Journey whenever core state changes
  const evening = useMemo(
    () =>
      composeEvening({
        homeX: state.homeX,
        homeY: state.homeY,
        wanderRadius: state.wanderRadius,
        seed: state.seed,
        gravityBias: state.gravityBias,
        modeOverride: state.modeOverride,
        voiceOverrides,
        paceScale: state.paceScale,
        sleepCoda,
        tasteBias,
      }),
    [state, voiceOverrides, sleepCoda, tasteBias],
  );

  // Sync composed evening into the Web Audio lookahead player & localStorage
  useEffect(() => {
    persistState(state);
  }, [state]);

  useEffect(() => {
    player.setBankListener(setBankStatus);
    player.onEnded = () => {
      setIsPlaying(false);
      setSleepCoda(false);
      showToast('Sleep coda resolved into stillness');
    };
    return () => {
      player.dispose();
    };
  }, [player, showToast]);

  useEffect(() => {
    player.setEvening(evening, 0);
    setCurSec(0);
    setLoopRange(null);
  }, [evening, player]);

  useEffect(() => {
    player.setVolume(volume, muted);
  }, [volume, muted, player]);

  // Gentle 4 Hz UI readout clock (canvas runs smoothly at 60fps via rAF)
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

  // Spacebar toggles Play/Pause cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        void togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay]);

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

  const handleToggleLoopChord = useCallback(
    (c: ComposedChord) => {
      if (loopRange && Math.abs(loopRange.startSec - c.at) < 0.2) {
        setLoopRange(null);
        player.setLoopRange(null);
        showToast('Returned to full evening');
        return;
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
      setCurSec(range.startSec);
      showToast(`Looping transition: ${range.label}`);
    },
    [evening.chords, loopRange, player, showToast],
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

  const gravityWord = state.gravityBias < 0.34 ? 'Still' : state.gravityBias < 0.72 ? 'Drifting' : 'Yearning';

  return (
    <div className="app-shell">
      {/* Main Full-Bleed Stage: Nocturnal Landscape OR Topographic Harmonic Atlas */}
      <main className="stage-wrap">
        {/* Top Floating Minimal Header */}
        <header className="top-bar">
          <div className="brand-pill">
            <span className="brand-name">vesper</span>
            <span className="brand-meta">
              {activeStop.title} · {activeChord ? keyLabel(activeChord.tonic, activeChord.modeKey) : ''}
            </span>
          </div>

          <div className="top-actions">
            <div className="view-tabs" role="tablist" aria-label="Workspace view">
              <button
                role="tab"
                aria-selected={view === 'land'}
                className={`view-tab ${view === 'land' ? 'active' : ''}`}
                onClick={() => setView('land')}
              >
                <Mountain size={14} /> Land
              </button>
              <button
                role="tab"
                aria-selected={view === 'atlas'}
                className={`view-tab ${view === 'atlas' ? 'active' : ''}`}
                onClick={() => setView('atlas')}
              >
                <Compass size={14} /> Atlas
              </button>
            </div>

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

        {view === 'land' ? (
          <LandView
            evening={evening}
            getTime={() => player.getCurrentTime()}
            getVoiceLevels={() => player.getVoiceLevels()}
            loopRange={loopRange}
            onSeek={handleSeek}
          />
        ) : (
          <AtlasView
            evening={evening}
            homeX={state.homeX}
            homeY={state.homeY}
            wanderRadius={state.wanderRadius}
            activeStopIdx={activeStop.index}
            isPlaying={isPlaying}
            onSelectHome={(x, y) => {
              setSleepCoda(false);
              setVoiceOverrides({});
              setState((s) => ({ ...s, homeX: x, homeY: y }));
            }}
            onWanderChange={(r) => {
              setSleepCoda(false);
              setState((s) => ({ ...s, wanderRadius: r }));
            }}
          />
        )}
      </main>

      {/* Whisper-Quiet Chord & Theory Narrative Card (Shown on Land View) */}
      {view === 'land' && activeChord && (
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
                  className={`choice-pill ${loopRange ? 'active' : ''}`}
                  onClick={() => handleToggleLoopChord(activeChord)}
                  title="Loop this 2-chord harmonic transition"
                  style={{ padding: '2px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Repeat size={11} />
                  {loopRange ? 'Looping' : 'Study'}
                </button>
              </div>
              <p className="whisper-why">{activeChord.why}</p>
            </div>

            {/* Clickable Macro-Form Stepper */}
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

      {/* Calm Bottom Transport Dock */}
      <footer className="transport-dock">
        <div className="dock-left">
          <div className="gravity-group" title="Harmonic Gravity: Still (drone) ↔ Drifting ↔ Yearning (chromatic)">
            <span className="gravity-label-text">Gravity</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(state.gravityBias * 100)}
              onChange={(e) => setState((s) => ({ ...s, gravityBias: Number(e.target.value) / 100 }))}
              className="vesper-slider"
              style={{ width: 78 }}
              aria-label="Harmonic gravity"
            />
            <span className="mono gravity-word" style={{ color: 'var(--text)', minWidth: 50 }}>
              {gravityWord}
            </span>
          </div>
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

          <span className="mono dock-clock" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {fmtClock(curSec)}<span className="dock-total"> / {fmtClock(evening.totalSec)}</span>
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
            style={{ width: 88 }}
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
