import { useEffect, useMemo, useRef, useState } from 'react';
import { keyLabel } from '../audio/core/model';
import { ATLAS_HEIGHT, ATLAS_WIDTH, blendAtlasAt, WORLDS } from '../audio/core/worlds';
import { fitAtlas, paintAtlasGround, toAtlasX, toAtlasY, toScreenX, toScreenY } from '../visuals/atlas';

export interface AtlasViewProps {
  homeX: number;
  homeY: number;
  isPlaying: boolean;
  /** 'sidebar' docks the DNA inspector cleanly below the map (desktop split-screen). */
  layout?: 'sidebar' | 'full';
  onSelectHome: (x: number, y: number) => void;
}

export function AtlasView({
  homeX,
  homeY,
  isPlaying,
  layout = 'full',
  onSelectHome,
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
          aria-label="Topographic Harmonic Atlas. Click or drag anywhere to move directly to that soundworld."
        >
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

          {/* Subtle Live Playback Aura */}
          {isPlaying && !dragPos && (
            <g transform={`translate(${homeSX.toFixed(1)}, ${homeSY.toFixed(1)})`} pointerEvents="none">
              <circle r="27" fill="rgba(230,198,135,0.09)" stroke="rgba(230,198,135,0.34)" strokeWidth="1" />
            </g>
          )}

          {/* Home Compass Rose Reticle */}
          <g transform={`translate(${homeSX.toFixed(1)}, ${homeSY.toFixed(1)})`} pointerEvents="none">
            <circle r="21" fill="rgba(230,198,135,0.06)" stroke="rgba(230,198,135,0.48)" strokeWidth="1" strokeDasharray="2 3" />
            <path d="M 0,-24 L 0,-15 M 0,15 L 0,24 M -24,0 L -15,0 M 15,0 L 24,0" stroke="rgba(242,221,178,0.6)" strokeWidth="1.1" />
            <circle r="11" fill="#111725" stroke="#f2ddb2" strokeWidth="1.9" />
            <circle r="3.4" fill="#f2ddb2" />
          </g>
        </svg>
      </div>

      {/* Docked Harmonic DNA Inspector (Single-Place Mode: click anywhere to move directly there!) */}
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

          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8, opacity: 0.85 }}>
            Click or drag anywhere on the map to stay &amp; evolve in that soundworld.
          </div>
        </aside>
      </div>
    </div>
  );
}
