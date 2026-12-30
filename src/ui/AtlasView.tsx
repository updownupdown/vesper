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
  /** 'sidebar' docks the DNA inspector & Wander bar cleanly below the map (desktop split-screen). */
  layout?: 'sidebar' | 'full';
  onSelectHome: (x: number, y: number) => void;
  onWanderChange: (r: number) => void;
}

const ROMANS = ['I', 'II', 'III', 'IV', 'V'];

export function AtlasView({
  evening,
  homeX,
  homeY,
  wanderRadius,
  activeStopIdx,
  isPlaying,
  layout = 'full',
  onSelectHome,
  onWanderChange,
}: AtlasViewProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 360, h: 360 });
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const update = () => {
      setSize({
        w: Math.max(240, Math.round(el.clientWidth)),
        h: Math.max(220, Math.round(el.clientHeight)),
      });
    };
    const obs = new ResizeObserver(update);
    obs.observe(el);
    update();
    return () => obs.disconnect();
  }, []);

  const isCompact = layout === 'sidebar' || size.w < 540;
  const tf = useMemo(
    () =>
      layout === 'sidebar'
        ? fitAtlas(size.w, size.h, 24, 24, 20)
        : fitAtlas(size.w, size.h, isCompact ? 18 : 38, isCompact ? 62 : 68, isCompact ? 22 : 24),
    [size, layout, isCompact],
  );

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !size.w) return;
    paintAtlasGround(el, tf);
  }, [tf, size]);

  const inspectX = dragPos?.x ?? homeX;
  const inspectY = dragPos?.y ?? homeY;
  const spot = useMemo(() => blendAtlasAt(inspectX, inspectY), [inspectX, inspectY]);

  // Smooth curved Evening Journey spline + diamond Pivot bridges
  const { pathD, pivots } = useMemo(() => {
    const pts = evening.stops.map((s) => ({
      x: toScreenX(tf, s.x),
      y: toScreenY(tf, s.y),
      stop: s,
    }));
    if (pts.length < 2) {
      return {
        pathD: '',
        pivots: [] as Array<{ x: number; y: number; lx: number; ly: number; label: string; showLabel: boolean }>,
      };
    }

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    const piv: Array<{ x: number; y: number; lx: number; ly: number; label: string; showLabel: boolean }> = [];

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const bend = (i % 2 === 0 ? -1 : 1) * Math.min(34, len * 0.16);
      const mx = (a.x + b.x) * 0.5 + nx * bend;
      const my = (a.y + b.y) * 0.5 + ny * bend;
      d += ` Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;

      if (a.stop.tonic !== b.stop.tonic || a.stop.dna.mode !== b.stop.dna.mode) {
        const bx = 0.25 * a.x + 0.5 * mx + 0.25 * b.x;
        const by = 0.25 * a.y + 0.5 * my + 0.25 * b.y;
        const lx = bx;
        const ly = by + (i % 2 === 0 ? -16 : 20);
        const tooCloseToPivot = piv.some((p) => Math.abs(p.lx - lx) < 115 && Math.abs(p.ly - ly) < 26);
        const tooCloseToWorld = WORLDS.some((w) => Math.hypot(toScreenX(tf, w.x) - lx, toScreenY(tf, w.y) - ly) < 52);
        piv.push({
          x: bx,
          y: by,
          lx,
          ly,
          label: `Pivot → ${keyLabel(b.stop.tonic, b.stop.dna.mode)}`,
          showLabel: !isCompact && !tooCloseToPivot && !tooCloseToWorld,
        });
      }
    }
    return { pathD: d, pivots: piv };
  }, [evening.stops, tf, isCompact]);

  const atlasCoordsFromEvent = (e: React.PointerEvent<SVGSVGElement>): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    let ax = Math.max(35, Math.min(ATLAS_WIDTH - 35, toAtlasX(tf, sx)));
    let ay = Math.max(35, Math.min(ATLAS_HEIGHT - 35, toAtlasY(tf, sy)));
    for (const w of WORLDS) {
      if (Math.hypot(w.x - ax, w.y - ay) < 28) {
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
  const homeSX = toScreenX(tf, inspectX);
  const homeSY = toScreenY(tf, inspectY);

  return (
    <div className={`atlas-panel ${layout === 'sidebar' ? 'sidebar-mode' : 'full-mode'}`}>
      <div ref={mapRef} className="atlas-map-stage">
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
          aria-label="Topographic Harmonic Atlas. Click or drag anywhere to move between soundworlds."
        >
          {/* Wander Radius Ring */}
          {wanderRadiusPx > 0 && (
            <circle
              cx={homeSX}
              cy={homeSY}
              r={wanderRadiusPx}
              fill="none"
              stroke="rgba(230,198,135,0.22)"
              strokeWidth="1.15"
              strokeDasharray="4 6"
              pointerEvents="none"
            />
          )}

          {/* Evening Journey Spline */}
          {pathD && !dragPos && (
            <g pointerEvents="none">
              <path d={pathD} fill="none" stroke="rgba(230,198,135,0.18)" strokeWidth="6" strokeLinecap="round" />
              <path d={pathD} fill="none" stroke="#f2e0b6" strokeWidth="1.8" strokeLinecap="round" />
            </g>
          )}

          {/* Pivot-Modulation Diamond Bridges */}
          {!dragPos &&
            pivots.map((p, idx) => (
              <g key={idx} pointerEvents="none">
                <g transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`}>
                  <polygon points="0,-5.5 5.5,0 0,5.5 -5.5,0" fill="#131928" stroke="#c49bd4" strokeWidth="1.4" />
                </g>
                {p.showLabel && (
                  <text
                    x={p.lx}
                    y={p.ly}
                    textAnchor="middle"
                    fill="#d8c3e6"
                    fontSize="12"
                    fontWeight="500"
                    style={{ fontFamily: 'var(--font-ui)', paintOrder: 'stroke', stroke: '#0a0e17', strokeWidth: 4 }}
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
            const labelY = isHomeOnWorld ? -26 : isCompact ? -11 : -14;
            const subY = isHomeOnWorld ? 30 : 18;
            return (
              <g key={w.id} transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`} pointerEvents="none">
                <circle r={isLead ? 4.8 : 3.4} fill={w.palette.accentHex} opacity={isLead ? 0.96 : 0.74} />
                <text
                  y={labelY}
                  textAnchor="middle"
                  fill={isLead ? '#f7f2e8' : '#cdd4e2'}
                  fontSize={isCompact ? '12' : '13'}
                  fontWeight={isLead ? '600' : '500'}
                  letterSpacing="0.02em"
                  style={{ fontFamily: 'var(--font-ui)', paintOrder: 'stroke', stroke: '#090d16', strokeWidth: 4 }}
                >
                  {isCompact ? w.short : w.name}
                </text>
                {!isCompact && (
                  <text
                    y={subY}
                    textAnchor="middle"
                    fill="#939eb2"
                    fontSize="12"
                    style={{ fontFamily: 'var(--font-mono)', paintOrder: 'stroke', stroke: '#090d16', strokeWidth: 3.5 }}
                  >
                    {keyLabel(w.tonic, w.dna.mode)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Journey Waypoints (with Roman numeral tags) */}
          {!dragPos &&
            evening.stops.slice(1).map((st) => {
              const sx = toScreenX(tf, st.x);
              const sy = toScreenY(tf, st.y);
              return (
                <g key={st.index} transform={`translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`} pointerEvents="none">
                  <circle r={5.5} fill="#111725" stroke="#e6c687" strokeWidth="1.9" />
                  <text
                    y={16}
                    textAnchor="middle"
                    fill="#e6c687"
                    fontSize="11"
                    fontWeight="600"
                    style={{ fontFamily: 'var(--font-mono)', paintOrder: 'stroke', stroke: '#090d16', strokeWidth: 3 }}
                  >
                    {ROMANS[st.index] ?? st.index + 1}
                  </text>
                </g>
              );
            })}

          {/* Live Playback Position Pulse */}
          {isPlaying && !dragPos && activeStop && (
            <g
              transform={`translate(${toScreenX(tf, activeStop.x).toFixed(1)}, ${toScreenY(tf, activeStop.y).toFixed(1)})`}
              pointerEvents="none"
            >
              <circle r="15" fill="rgba(230,198,135,0.16)" stroke="rgba(230,198,135,0.52)" strokeWidth="1.1" />
            </g>
          )}

          {/* Home Compass Rose Reticle (matching harmonic_atlas_map_desktop!) */}
          <g transform={`translate(${homeSX.toFixed(1)}, ${homeSY.toFixed(1)})`} pointerEvents="none">
            <circle r="21" fill="rgba(230,198,135,0.06)" stroke="rgba(230,198,135,0.48)" strokeWidth="1" strokeDasharray="2 3" />
            <path d="M 0,-24 L 0,-15 M 0,15 L 0,24 M -24,0 L -15,0 M 15,0 L 24,0" stroke="rgba(242,221,178,0.6)" strokeWidth="1.1" />
            <circle r="11" fill="#111725" stroke="#f2ddb2" strokeWidth="1.9" />
            <circle r="3.4" fill="#f2ddb2" />
          </g>
        </svg>
      </div>

      {/* Docked Harmonic DNA Inspector & Wander Radius Footer (NEVER overlaps map labels!) */}
      <div className="atlas-dock-footer">
        <aside className="atlas-dna-card" aria-label="Harmonic DNA at selected spot">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <strong style={{ fontSize: 13.5, fontWeight: 600 }}>{spot.title}</strong>
            <span className="mono" style={{ fontSize: 12, color: 'var(--gold)' }}>
              {keyLabel(spot.tonic, spot.dna.mode)}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{spot.subtitle}</div>

          <div className="dna-bar-row" style={{ marginTop: 9 }}>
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

        <div className="atlas-wander-bar">
          <span>Wander Radius</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(wanderRadius * 100)}
            onChange={(e) => onWanderChange(Number(e.target.value) / 100)}
            className="vesper-slider"
            style={{ flex: 1, minWidth: 80 }}
            aria-label="Evening wander radius"
          />
          <span className="mono" style={{ color: 'var(--text)', minWidth: 54, textAlign: 'right' }}>
            {wanderRadius < 0.08 ? 'Stay' : `${evening.stops.length} stops`}
          </span>
        </div>
      </div>
    </div>
  );
}
