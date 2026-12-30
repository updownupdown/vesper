import { useEffect, useRef } from 'react';
import type { ComposedEvening, VoiceKey } from '../audio/core/model';
import type { LoopRange } from '../audio/engine/player';
import { createLandscapeState, playheadXOf, pxPerSecOf, renderLandscape } from '../visuals/landscape';

export interface LandViewProps {
  evening: ComposedEvening;
  getTime: () => number;
  getVoiceLevels: () => Record<VoiceKey, number>;
  loopRange: LoopRange | null;
  holdActive: boolean;
  gravityBias: number;
  onSeek: (sec: number) => void;
}

export function LandView({ evening, getTime, getVoiceLevels, loopRange, holdActive, gravityBias, onSeek }: LandViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visualStateRef = useRef(createLandscapeState());
  const liveRef = useRef({ evening, getTime, getVoiceLevels, loopRange, holdActive, gravityBias });
  liveRef.current = { evening, getTime, getVoiceLevels, loopRange, holdActive, gravityBias };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let raf = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      const { evening: ev, getTime: gt, getVoiceLevels: gvl, loopRange: lr, holdActive: ha, gravityBias: gb } = liveRef.current;
      renderLandscape(el, {
        evening: ev,
        curSec: gt(),
        liveClock: now / 1000,
        voiceLevels: gvl(),
        loopRange: lr,
        holdActive: ha,
        gravityBias: gb,
        state: visualStateRef.current,
      });
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const nowX = playheadXOf(rect.width);
    const pxPerSec = pxPerSecOf(rect.width, evening.totalSec);
    const targetSec = getTime() + (x - nowX) / pxPerSec;
    onSeek(Math.max(0, Math.min(evening.totalSec - 0.1, targetSec)));
  };

  return (
    <canvas
      ref={canvasRef}
      className="land-canvas"
      onClick={handleClick}
      aria-label="Nocturnal harmonic landscape visualization. Click anywhere to seek."
    />
  );
}
