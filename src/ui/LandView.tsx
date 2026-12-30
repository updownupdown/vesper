import { useEffect, useRef } from 'react';
import type { ComposedEvening, VoiceKey } from '../audio/core/model';
import type { LoopRange } from '../audio/engine/player';
import { createLandscapeState, hitTestMedallion, playheadXOf, pxPerSecOf, renderLandscape } from '../visuals/landscape';

export interface LandViewProps {
  evening: ComposedEvening;
  getTime: () => number;
  getVoiceLevels: () => Record<VoiceKey, number>;
  loopRange: LoopRange | null;
  holdActive: boolean;
  gravityBias: number;
  mutedVoices: ReadonlySet<VoiceKey>;
  onSeek: (sec: number) => void;
  onToggleVoice: (voice: VoiceKey, solo: boolean) => void;
}

export function LandView({
  evening,
  getTime,
  getVoiceLevels,
  loopRange,
  holdActive,
  gravityBias,
  mutedVoices,
  onSeek,
  onToggleVoice,
}: LandViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visualStateRef = useRef(createLandscapeState());
  const hoveredRef = useRef<VoiceKey | null>(null);
  const liveRef = useRef({ evening, getTime, getVoiceLevels, loopRange, holdActive, gravityBias, mutedVoices });
  liveRef.current = { evening, getTime, getVoiceLevels, loopRange, holdActive, gravityBias, mutedVoices };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let raf = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      const {
        evening: ev,
        getTime: gt,
        getVoiceLevels: gvl,
        loopRange: lr,
        holdActive: ha,
        gravityBias: gb,
        mutedVoices: mv,
      } = liveRef.current;
      renderLandscape(el, {
        evening: ev,
        curSec: gt(),
        liveClock: now / 1000,
        voiceLevels: gvl(),
        loopRange: lr,
        holdActive: ha,
        gravityBias: gb,
        mutedVoices: mv,
        hoveredVoice: hoveredRef.current,
        state: visualStateRef.current,
      });
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const hit = hitTestMedallion(visualStateRef.current, e.clientX - rect.left, e.clientY - rect.top);
    hoveredRef.current = hit;
    el.title = hit ? 'Click to mute/restore instrument · Shift+Click to solo' : 'Click landscape to seek timeline';
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = hitTestMedallion(visualStateRef.current, x, y);
    if (hit) {
      onToggleVoice(hit, e.shiftKey);
      return;
    }
    const nowX = playheadXOf(rect.width);
    const pxPerSec = pxPerSecOf(rect.width, evening.totalSec);
    const targetSec = getTime() + (x - nowX) / pxPerSec;
    onSeek(Math.max(0, Math.min(evening.totalSec - 0.1, targetSec)));
  };

  return (
    <canvas
      ref={canvasRef}
      className="land-canvas"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        hoveredRef.current = null;
      }}
      onClick={handleClick}
      aria-label="Nocturnal harmonic landscape visualization. Click instrument medallions to mute or solo, or click sky/hills to seek."
    />
  );
}
