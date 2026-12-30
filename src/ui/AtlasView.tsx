import { useEffect, useMemo, useRef, useState } from 'react';
import { keyLabel, type ComposedEvening } from '../audio/core/model';
import { ATLAS_HEIGHT, ATLAS_WIDTH, blendAtlasAt, WORLDS } from '../audio/core/worlds';
import { fitAtlas, paintAtlasGround, toAtlasX, toAtlasY, toScreenX, toScreenY } from '../visuals/atlas';

export interface AtlasViewProps {
  evening: ComposedEvening;
  homeX: number;
  homeY: number;
  wanderRadius: number;
  activeStopIdx: number;
  isPlaying: boolean;
  onSelectHome: (x: number, y: number) => void;
  onWanderChange: (r: number) => void;
}

export function AtlasView({
  evening,
  homeX,
  homeY,
  wanderRadius,
  activeStopIdx,
  isPlaying,
  onSelectHome,
  onWanderChange,
}: AtlasViewProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 800, h: 520 });
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => {
      setSize({ w: Math.max(320, Math.round(el.clientWidth)), h: Math.max(260, Math.round(el.clientHeight)) });
    });
    obs.observe(el);
    setSize({ w: Math.max(320, Math.round(el.clientWidth)), h: Math.max(260, Math.round(el.clientHeight)) });
    return () => obs.disconnect();
  }, []);

  const isMobile = size.w < 640;
  const tf = useMemo(
    () => fitAtlas(size.w, size.h, isMobile ? 16 : 36, isMobile ? 64 : 68, isMobile ? 248 : 88),
    [size, isMobile],
  );

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !size.w) return;
    paintAtlasGround(el, tf);
  }, [tf, size]);

  const inspectX = dragPos?.x ?? homeX;
  const inspectY = dragPos?.y ?? homeY;
  const spot = useMemo(() => blendAtlasAt(inspectX, inspectY), [inspectX, inspectY]);

  // Build smooth SVG quadratic spline connecting Evening Journey stops with collision-free pivot labels
  const { pathD, pivots } = useMemo(() => {
    const pts = evening.stops.map((s) => ({
      x: toScreenX(tf, s.x),
      y: toScreenY(tf, s.y),
      stop: s,
    }));
    if (pts.length < 2) return { pathD: '', pivots: [] as Array<{ x: number; y: number; lx: number; ly: number; label: string; showLabel: boolean }> };

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    const piv: Array<{ x: number; y: number; lx: number; ly: number; label: string; showLabel: boolean }> = [];

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      // Curve gently outward perpendicular to segment
      const nx = -dy / len;
      const ny = dx / len;
      const bend = (i % 2 === 0 ? -1 : 1) * Math.min(36, len * 0.16);
      const mx = (a.x + b.x) * 0.5 + nx * bend;
      const my = (a.y + b.y) * 0.5 + ny * bend;
      d += ` Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;

      if (a.stop.tonic !== b.stop.tonic || a.stop.dna.mode !== b.stop.dna.mode) {
        const bx = 0.25 * a.x + 0.5 * mx + 0.25 * b.x;
        const by = 0.25 * a.y + 0.5 * my + 0.25 * b.y;
        const lyOff = (i % 2 === 0 ? -18 : 22);
        const lx = bx;
        const ly = by + lyOff;
        // Hide pivot text on narrow phones or if too close to an existing pivot label or world node
        const tooCloseToPivot = piv.some((p) => Math.abs(p.lx - lx) < 120 && Math.abs(p.ly - ly) < 26);
        const tooCloseToWorld = WORLDS.some((w) => Math.hypot(toScreenX(tf, w.x) - lx, toScreenY(tf, w.y) - ly) < 58);
        piv.push({
          x: bx,
          y: by,
          lx,
          ly,
          label: `Pivot → ${keyLabel(b.stop.tonic, b.stop.dna.mode)}`,
          showLabel: !isMobile && !tooCloseToPivot && !tooCloseToWorld,
        });
      }
    }
    return { pathD: d, pivots: piv };
  }, [evening.stops, tf, isMobile]);

  const atlasCoordsFromEvent = (e: React.PointerEvent<SVGSVGElement>): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    let ax = Math.max(35, Math.min(ATLAS_WIDTH - 35, toAtlasX(tf, sx)));
    let ay = Math.max(35, Math.min(ATLAS_HEIGHT - 35, toAtlasY(tf, sy)));
    // Soft magnetic snap within 26 atlas units of a world
    for (const w of WORLDS) {
      if (Math.hypot(w.x - ax, w.y - ay) < 26) {
        ax = w.x;
        ay = w.y;
        break;
      }
    }
    return { x: Math.round(ax), y: Math.round(ay) };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragPos(atlasCoordsFromEvent(e));
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    setDragPos(atlasCoordsFromEvent(e));
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const finalPos = atlasCoordsFromEvent(e);
    setDragPos(null);
    onSelectHome(finalPos.x, finalPos.y);
  };

  const activeStop = evening.stops[activeStopIdx] ?? evening.stops[0];
  const wanderRadiusPx = wanderRadius >= 0.08 ? (180 + (680 - 180) * wanderRadius) * tf.scale : 0;

  return (
    <div ref={wrapRef} className="atlas-wrap">
      <canvas ref={canvasRef} className="atlas-canvas" aria-hidden="true" />
      <svg
        className="atlas-svg"
        width={size.w}
        height={size.h}
        viewBox={`0 0 ${size.w} ${size.h}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          draggingRef.current = false;
          setDragPos(null);
        }}
        role="application"
        aria-label="Topographic Harmonic Atlas. Tap or drag anywhere to set your home soundworld."
      >
        {/* Wander Radius Ring */}
        {wanderRadiusPx > 0 && (
          <circle
            cx={toScreenX(tf, inspectX)}
            cy={toScreenY(tf, inspectY)}
            r={wanderRadiusPx}
            fill="none"
            stroke="rgba(230,198,135,0.22)"
            strokeWidth="1.2"
            strokeDasharray="4 6"
            pointerEvents="none"
          />
        )}

        {/* Evening Journey Spline */}
        {pathD && !dragPos && (
          <g pointerEvents="none">
            <path d={pathD} fill="none" stroke="rgba(230,198,135,0.16)" strokeWidth="6" strokeLinecap="round" />
            <path d={pathD} fill="none" stroke="#f1deb4" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}

        {/* Pivot-Modulation Diamond Bridges */}
        {!dragPos &&
          pivots.map((p, idx) => (
            <g key={idx} pointerEvents="none">
              <g transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`}>
                <polygon points="0,-6 6,0 0,6 -6,0" fill="#141a29" stroke="#c49bd4" strokeWidth="1.5" />
              </g>
              {p.showLabel && (
                <text
                  x={p.lx}
                  y={p.ly}
                  textAnchor="middle"
                  fill="#d8c3e6"
                  fontSize="12"
                  fontWeight="500"
                  style={{ fontFamily: 'var(--font-ui)', paintOrder: 'stroke', stroke: '#0c101a', strokeWidth: 4 }}
                >
                  {p.label}
                </text>
              )}
            </g>
          ))}

        {/* 8 Anchor Soundworld Landmarks */}
        {WORLDS.map((w) => {
          const cx = toScreenX(tf, w.x);
          const cy = toScreenY(tf, w.y);
          const isLead = spot.lead.id === w.id;
          const isHomeOnWorld = Math.hypot(inspectX - w.x, inspectY - w.y) < 28;
          const labelY = isHomeOnWorld ? -27 : isMobile ? -11 : -14;
          const subY = isHomeOnWorld ? 31 : 19;
          return (
            <g key={w.id} transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`} pointerEvents="none">
              <circle r={isLead ? 5 : 3.5} fill={w.palette.accentHex} opacity={isLead ? 0.95 : 0.72} />
              <text
                y={labelY}
                textAnchor="middle"
                fill={isLead ? '#f6f1e6' : '#cfd6e3'}
                fontSize={isMobile ? '12' : '13'}
                fontWeight={isLead ? '600' : '500'}
                letterSpacing="0.02em"
                style={{ fontFamily: 'var(--font-ui)', paintOrder: 'stroke', stroke: '#0b0f18', strokeWidth: 4 }}
              >
                {isMobile ? w.short : w.name}
              </text>
              {!isMobile && (
                <text
                  y={subY}
                  textAnchor="middle"
                  fill="#939eb2"
                  fontSize="12"
                  style={{ fontFamily: 'var(--font-mono)', paintOrder: 'stroke', stroke: '#0b0f18', strokeWidth: 3.5 }}
                >
                  {keyLabel(w.tonic, w.dna.mode)}
                </text>
              )}
            </g>
          );
        })}

        {/* Journey Stops */}
        {!dragPos &&
          evening.stops.slice(1).map((st) => (
            <circle
              key={st.index}
              cx={toScreenX(tf, st.x)}
              cy={toScreenY(tf, st.y)}
              r={5.5}
              fill="#121825"
              stroke="#e6c687"
              strokeWidth="2"
              pointerEvents="none"
            />
          ))}

        {/* Live Playback Position Pulse */}
        {isPlaying && !dragPos && activeStop && (
          <g
            transform={`translate(${toScreenX(tf, activeStop.x).toFixed(1)}, ${toScreenY(tf, activeStop.y).toFixed(1)})`}
            pointerEvents="none"
          >
            <circle r="15" fill="rgba(230,198,135,0.16)" stroke="rgba(230,198,135,0.45)" strokeWidth="1" />
          </g>
        )}

        {/* Home Compass Reticle */}
        <g transform={`translate(${toScreenX(tf, inspectX).toFixed(1)}, ${toScreenY(tf, inspectY).toFixed(1)})`} pointerEvents="none">
          <circle r="20" fill="rgba(230,198,135,0.08)" stroke="rgba(230,198,135,0.55)" strokeWidth="1.2" />
          <circle r="11" fill="#121825" stroke="#f2ddb2" strokeWidth="2" />
          <circle r="3.5" fill="#f2ddb2" />
        </g>
      </svg>

      {/* Floating Frosted Harmonic DNA Inspector Card */}
      <aside className="atlas-dna-card" aria-label="Harmonic DNA at selected spot">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <strong style={{ fontSize: 14, fontWeight: 600 }}>{spot.title}</strong>
          <span className="mono" style={{ fontSize: 12, color: 'var(--gold)' }}>
            {keyLabel(spot.tonic, spot.dna.mode)}
          </span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{spot.subtitle}</div>

        <div className="dna-bar-row" style={{ marginTop: 10 }}>
          <span>Gravity</span>
          <div className="dna-bar-track">
            <div className="dna-bar-fill" style={{ width: `${Math.round(spot.dna.gravity * 100)}%` }} />
          </div>
          <span className="mono" style={{ textAlign: 'right' }}>{Math.round(spot.dna.gravity * 100)}%</span>
        </div>
        <div className="dna-bar-row">
          <span>Suspension</span>
          <div className="dna-bar-track">
            <div className="dna-bar-fill" style={{ width: `${Math.round(spot.dna.suspensionRate * 100)}%`, background: 'var(--cyan)' }} />
          </div>
          <span className="mono" style={{ textAlign: 'right' }}>{Math.round(spot.dna.suspensionRate * 100)}%</span>
        </div>
        <div className="dna-bar-row">
          <span>Chromatic</span>
          <div className="dna-bar-track">
            <div className="dna-bar-fill" style={{ width: `${Math.round(spot.dna.chromaticism * 100)}%`, background: 'var(--lavender)' }} />
          </div>
          <span className="mono" style={{ textAlign: 'right' }}>{Math.round(spot.dna.chromaticism * 100)}%</span>
        </div>
      </aside>

      {/* Bottom-Left Wander Radius Bar */}
      <div className="atlas-wander-bar">
        <span>Wander Radius</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(wanderRadius * 100)}
          onChange={(e) => onWanderChange(Number(e.target.value) / 100)}
          className="vesper-slider"
          style={{ width: 120 }}
          aria-label="Evening wander radius"
        />
        <span className="mono" style={{ color: 'var(--text)', minWidth: 58, textAlign: 'right' }}>
          {wanderRadius < 0.08 ? 'Stay' : `${evening.stops.length} stops`}
        </span>
      </div>
    </div>
  );
}
