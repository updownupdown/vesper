import { useEffect, useRef, useState } from 'react';
import { Download, Heart, Moon, Radio, Repeat, RotateCcw, Share2, Trash2, X } from 'lucide-react';
import { MODE_SPECS, type ComposedChord, type ComposedEvening, type ModeKey, type VoiceKey } from '../audio/core/model';
import { VOICE_KEYS, VOICE_META } from '../audio/core/worlds';
import type { MidiDeviceInfo } from '../audio/engine/midi';
import type { LoopRange } from '../audio/engine/player';
import { SAMPLE_CREDITS, type BankStatus } from '../audio/engine/samples';
import type { LovedMoment } from '../state/storage';

export interface TuneDrawerProps {
  open: boolean;
  evening: ComposedEvening;
  activeChord: ComposedChord | null;
  activeMix: Record<VoiceKey, number>;
  voiceOverrides: Partial<Record<VoiceKey, number>>;
  modeOverride: ModeKey | 'auto';
  paceScale: number;
  bankStatus: BankStatus;
  loopRange: LoopRange | null;
  moments: LovedMoment[];
  midiSupported: boolean;
  midiEnabled: boolean;
  midiDevices: MidiDeviceInfo[];
  exporting: boolean;
  onClose: () => void;
  onVoiceChange: (v: VoiceKey, val: number) => void;
  onResetVoices: () => void;
  onModeChange: (m: ModeKey | 'auto') => void;
  onPaceChange: (p: number) => void;
  onSeekChord: (c: ComposedChord) => void;
  onToggleLoopChord: (c: ComposedChord) => void;
  onTriggerSleepCoda: () => void;
  onExportWav: () => void;
  onShareUrl: () => void;
  onToggleMidi: () => void;
  onSelectMidi: (id: string) => void;
  onLoadMoment: (m: LovedMoment) => void;
  onDeleteMoment: (id: string) => void;
}

const MODE_OPTIONS: Array<{ key: ModeKey | 'auto'; label: string }> = [
  { key: 'auto', label: 'World Auto' },
  { key: 'aeolian', label: MODE_SPECS.aeolian.name },
  { key: 'dorian', label: MODE_SPECS.dorian.name },
  { key: 'mixolydian', label: MODE_SPECS.mixolydian.name },
  { key: 'lydian', label: MODE_SPECS.lydian.name },
  { key: 'ionian', label: MODE_SPECS.ionian.name },
  { key: 'phrygian', label: MODE_SPECS.phrygian.name },
];

export function TuneDrawer(props: TuneDrawerProps) {
  const [tab, setTab] = useState<'voices' | 'theory' | 'studio'>('voices');
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [tab, props.open]);

  if (!props.open) return null;

  const { critic } = props.evening;

  return (
    <div className="drawer-backdrop" onClick={props.onClose} role="dialog" aria-modal="true" aria-label="Vesper studio controls">
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <strong style={{ fontSize: 15, fontWeight: 600 }}>Studio &amp; Theory</strong>
          <button className="icon-pill" onClick={props.onClose} aria-label="Close drawer">
            <X size={15} /> Close
          </button>
        </div>

        <div className="drawer-tabs">
          <button className={`drawer-tab ${tab === 'voices' ? 'active' : ''}`} onClick={() => setTab('voices')}>
            Voices &amp; Mode
          </button>
          <button className={`drawer-tab ${tab === 'theory' ? 'active' : ''}`} onClick={() => setTab('theory')}>
            Theory &amp; Critic
          </button>
          <button className={`drawer-tab ${tab === 'studio' ? 'active' : ''}`} onClick={() => setTab('studio')}>
            Export &amp; Credits
          </button>
        </div>

        <div ref={bodyRef} className="drawer-body">
          {tab === 'voices' && (
            <>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <p className="section-label" style={{ margin: 0 }}>Acoustic Ensemble</p>
                  {Object.keys(props.voiceOverrides).length > 0 && (
                    <button className="choice-pill" onClick={props.onResetVoices}>
                      <RotateCcw size={12} style={{ verticalAlign: -1, marginRight: 4 }} />
                      Reset mix
                    </button>
                  )}
                </div>
                {VOICE_KEYS.map((vk) => {
                  const meta = VOICE_META[vk];
                  const val = props.voiceOverrides[vk] ?? props.activeMix[vk] ?? 0;
                  return (
                    <div key={vk} className="voice-row" title={meta.hint}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: meta.color, flexShrink: 0 }} />
                        <span>{meta.short}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(val * 100)}
                        onChange={(e) => props.onVoiceChange(vk, Number(e.target.value) / 100)}
                        className="vesper-slider"
                        aria-label={meta.label}
                      />
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'right' }}>
                        {Math.round(val * 100)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div>
                <p className="section-label">Modal Grammar</p>
                <div className="pill-grid">
                  {MODE_OPTIONS.map((m) => (
                    <button
                      key={m.key}
                      className={`choice-pill ${props.modeOverride === m.key ? 'active' : ''}`}
                      onClick={() => props.onModeChange(m.key)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <p className="section-label" style={{ margin: 0 }}>Harmonic Pace</p>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--text-soft)' }}>
                    {props.paceScale < 0.85 ? 'Flowing' : props.paceScale > 1.2 ? 'Glacial' : 'Unhurried'} ({props.paceScale.toFixed(2)}×)
                  </span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={155}
                  value={Math.round(props.paceScale * 100)}
                  onChange={(e) => props.onPaceChange(Number(e.target.value) / 100)}
                  className="vesper-slider"
                  style={{ width: '100%' }}
                  aria-label="Harmonic pace multiplier"
                />
              </div>
            </>
          )}

          {tab === 'theory' && (
            <>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <p className="section-label" style={{ margin: 0 }}>Chord Storyboard &amp; Tap-to-Loop</p>
                  {props.loopRange && (
                    <button
                      className="choice-pill active"
                      onClick={() => props.activeChord && props.onToggleLoopChord(props.activeChord)}
                    >
                      <Repeat size={12} style={{ verticalAlign: -1, marginRight: 4 }} />
                      Exit loop
                    </button>
                  )}
                </div>
                <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-muted)' }}>
                  Click a chord to jump there, or click the loop icon to repeat a 2-chord harmonic transition and study how it resolves.
                </p>
                <div className="chord-strip">
                  {props.evening.chords.slice(0, 48).map((c) => {
                    const isActive = props.activeChord?.index === c.index;
                    return (
                      <div key={c.index} className={`chord-tile ${isActive ? 'active' : ''}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                          <button
                            onClick={() => props.onSeekChord(c)}
                            style={{ fontWeight: 600, fontSize: 13, textAlign: 'left', padding: 0 }}
                          >
                            {c.symbol}
                          </button>
                          <button
                            onClick={() => props.onToggleLoopChord(c)}
                            title="Loop this 2-chord transition"
                            style={{ color: 'var(--text-muted)', padding: 2 }}
                            aria-label={`Loop transition into ${c.symbol}`}
                          >
                            <Repeat size={12} />
                          </button>
                        </div>
                        <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          {c.roman} · {c.dur.toFixed(1)}s
                        </div>
                        {(c.suspension || c.isArrival || c.isPivot) && (
                          <div
                            style={{
                              fontSize: 12,
                              marginTop: 3,
                              color: c.isPivot ? 'var(--lavender)' : c.suspension ? 'var(--cyan)' : 'var(--gold)',
                            }}
                          >
                            {c.isPivot ? 'Pivot' : c.suspension ? c.suspension.kind.split(' ')[0] + ' sus' : c.cadence}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="section-label">Compositional Critic (This Evening)</p>
                <div className="critic-row">
                  <span style={{ color: 'var(--text-soft)' }}>Arc–Tension Correlation</span>
                  <span className="mono" style={{ color: 'var(--gold)' }}>r = {critic.arcCorr.toFixed(2)}</span>
                </div>
                <div className="critic-row">
                  <span style={{ color: 'var(--text-soft)' }}>Voice-Leading Parsimony</span>
                  <span className="mono">{critic.vlAvg.toFixed(2)} st / voice</span>
                </div>
                <div className="critic-row">
                  <span style={{ color: 'var(--text-soft)' }}>Cadence Fulfillment</span>
                  <span className="mono">{critic.cadRate}%</span>
                </div>
                <div className="critic-row">
                  <span style={{ color: 'var(--text-soft)' }}>Melodic Stepwise Flow</span>
                  <span className="mono">{critic.melStepPct}%</span>
                </div>
                <div className="critic-row">
                  <span style={{ color: 'var(--text-soft)' }}>Unique 4-Chord Stretches</span>
                  <span className="mono" style={{ color: 'var(--gold)' }}>{critic.unique4GramPct}%</span>
                </div>
                <div className="critic-row">
                  <span style={{ color: 'var(--text-soft)' }}>Lower-Interval Limit (Clean Bass)</span>
                  <span className="mono">{critic.lilCompliancePct}%</span>
                </div>
                <div className="critic-row">
                  <span style={{ color: 'var(--text-soft)' }}>Suspensions · Mediants · Pivots</span>
                  <span className="mono">{critic.suspCount} · {critic.mediantCount} · {critic.pivotCount}</span>
                </div>
              </div>
            </>
          )}

          {tab === 'studio' && (
            <>
              <div>
                <p className="section-label">Actions &amp; Export</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button className="action-btn primary" onClick={props.onExportWav} disabled={props.exporting}>
                    <Download size={14} />
                    {props.exporting ? 'Rendering WAV…' : 'Export WAV'}
                  </button>
                  <button className="action-btn" onClick={props.onShareUrl}>
                    <Share2 size={14} />
                    Copy Seed URL
                  </button>
                  <button className="action-btn" onClick={props.onTriggerSleepCoda} style={{ gridColumn: '1 / -1' }}>
                    <Moon size={14} />
                    Compose Musical Sleep Coda (Resolves to Stillness)
                  </button>
                </div>
              </div>

              {props.midiSupported && (
                <div>
                  <p className="section-label">Web MIDI Output Bridge</p>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                      className={`action-btn ${props.midiEnabled ? 'primary' : ''}`}
                      onClick={props.onToggleMidi}
                    >
                      <Radio size={14} />
                      {props.midiEnabled ? 'MIDI Out Active' : 'Enable MIDI Out'}
                    </button>
                    {props.midiDevices.length > 0 && (
                      <select
                        onChange={(e) => props.onSelectMidi(e.target.value)}
                        style={{
                          flex: 1,
                          padding: '8px 10px',
                          borderRadius: 10,
                          background: 'rgba(255,255,255,0.05)',
                          border: '1px solid var(--border)',
                          fontSize: 12,
                        }}
                        aria-label="Select MIDI output device"
                      >
                        {props.midiDevices.map((d) => (
                          <option key={d.id} value={d.id} style={{ background: '#101624' }}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              <div>
                <p className="section-label">Moments That Moved Me ({props.moments.length})</p>
                {props.moments.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                    Tap the heart icon while listening to save a moment’s exact seed &amp; Harmonic DNA. Vesper quietly learns your preferences locally.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {props.moments.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '8px 10px',
                          borderRadius: 10,
                          border: '1px solid var(--border)',
                          background: 'rgba(255,255,255,0.03)',
                        }}
                      >
                        <button onClick={() => props.onLoadMoment(m)} style={{ textAlign: 'left', flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 500 }}>
                            <Heart size={11} style={{ verticalAlign: -1, marginRight: 5, color: 'var(--rose)' }} />
                            {m.title} · {m.chordSymbol}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{m.tag}</div>
                        </button>
                        <button
                          onClick={() => props.onDeleteMoment(m.id)}
                          style={{ color: 'var(--text-muted)', padding: 4 }}
                          aria-label="Remove saved moment"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <p className="section-label" style={{ margin: 0 }}>CC0 / Public Domain Acoustic Samples</p>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {props.bankStatus.total > 0 ? `${props.bankStatus.loaded}/${props.bankStatus.total} loaded` : 'Ready on Play'}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {SAMPLE_CREDITS.map((c) => (
                    <div key={c.instrument} style={{ fontSize: 12, color: 'var(--text-soft)', lineHeight: 1.35 }}>
                      <strong style={{ color: 'var(--text)', fontWeight: 500 }}>{c.instrument}</strong> — {c.source}{' '}
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>({c.license})</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
