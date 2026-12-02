import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { AudioFrame } from '../types/wiber';

interface BlingLayerProps {
  frame: AudioFrame;
  hidden?: boolean;
}

const NOTE_GLYPHS = ['♪', '♫', '♬', '♩', '✦', '✧', '★', '♪', '♫', '✦'];
const CONFETTI_COLORS = ['#ffd447', '#ff2bd6', '#2de2e6', '#b6ff3b', '#a46bff', '#ff8a3d', '#ffffff'];

interface ConfettiPiece {
  id: number;
  x: number;
  delay: number;
  dur: number;
  rot: number;
  drift: number;
  color: string;
  shape: 'rect' | 'circle' | 'star';
}

/** Floating music notes, edge glow, sparkles and drop confetti layered over the stage. */
export const BlingLayer = memo(function BlingLayer({ frame, hidden }: BlingLayerProps) {
  const notes = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        id: i,
        glyph: NOTE_GLYPHS[i % NOTE_GLYPHS.length],
        // keep notes mostly at the edges so the stage stays readable
        left: i % 2 === 0 ? 1 + Math.random() * 16 : 83 + Math.random() * 16,
        size: 14 + Math.random() * 22,
        delay: -Math.random() * 14,
        dur: 9 + Math.random() * 8,
        sway: 12 + Math.random() * 30,
        hue: Math.floor(Math.random() * 360),
      })),
    [],
  );

  const [burst, setBurst] = useState<{ key: number; pieces: ConfettiPiece[] } | null>(null);
  const lastBurstRef = useRef(0);
  const prevDropRef = useRef(0);

  useEffect(() => {
    const now = performance.now();
    const rising = frame.dropPulse > 0.85 && prevDropRef.current < 0.5;
    prevDropRef.current = frame.dropPulse;
    if ((frame.isDrop || rising) && now - lastBurstRef.current > 1800) {
      lastBurstRef.current = now;
      const pieces: ConfettiPiece[] = Array.from({ length: 70 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 2.2 + Math.random() * 1.6,
        rot: (Math.random() - 0.5) * 1440,
        drift: (Math.random() - 0.5) * 220,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        shape: i % 7 === 0 ? 'star' : i % 3 === 0 ? 'circle' : 'rect',
      }));
      setBurst({ key: now, pieces });
    }
  }, [frame.isDrop, frame.dropPulse]);

  useEffect(() => {
    if (!burst) return;
    const t = window.setTimeout(() => setBurst(null), 4200);
    return () => window.clearTimeout(t);
  }, [burst]);

  if (hidden) return null;

  return (
    <div
      className={`bling-layer ${frame.dropPulse > 0.35 ? 'is-drop' : ''}`}
      aria-hidden="true"
      style={
        {
          '--beat': frame.active ? frame.beatImpulse.toFixed(2) : '0',
          '--energy': frame.active ? frame.energy.toFixed(2) : '0',
        } as CSSProperties
      }
    >
      <div className="bling-vignette" />
      <div className="bling-notes">
        {notes.map((n) => (
          <span
            key={n.id}
            className="bling-note"
            style={
              {
                left: `${n.left}%`,
                fontSize: `${n.size}px`,
                animationDelay: `${n.delay}s`,
                animationDuration: `${n.dur}s`,
                '--sway': `${n.sway}px`,
                '--hue': n.hue,
              } as CSSProperties
            }
          >
            {n.glyph}
          </span>
        ))}
      </div>

      {burst && (
        <div className="bling-confetti" key={burst.key}>
          <div className="bling-drop-splash">
            <span>DROP!</span>
          </div>
          {burst.pieces.map((c) => (
            <i
              key={c.id}
              className={`confetti-piece shape-${c.shape}`}
              style={
                {
                  left: `${c.x}%`,
                  background: c.shape === 'star' ? 'transparent' : c.color,
                  color: c.color,
                  animationDelay: `${c.delay}s`,
                  animationDuration: `${c.dur}s`,
                  '--rot': `${c.rot}deg`,
                  '--drift': `${c.drift}px`,
                } as CSSProperties
              }
            >
              {c.shape === 'star' ? '✦' : null}
            </i>
          ))}
        </div>
      )}
    </div>
  );
});
