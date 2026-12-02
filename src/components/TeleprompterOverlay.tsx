import { memo, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';

interface TeleprompterOverlayProps {
  open: boolean;
  text: string;
  speed: number;
  onClose: () => void;
}

export const TeleprompterOverlay = memo(function TeleprompterOverlay({
  open,
  text,
  speed,
  onClose,
}: TeleprompterOverlayProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrolling, setScrolling] = useState(true);

  useEffect(() => {
    if (!open || !scrolling || speed <= 0) return;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (scrollRef.current) {
        scrollRef.current.scrollTop += speed * dt;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, scrolling, speed]);

  if (!open) return null;

  return (
    <div className="teleprompter-monitor" aria-label="On-Stage Lyric and Chord Monitor">
      <div className="teleprompter-bar">
        <span className="teleprompter-tag">STAGE MONITOR</span>
        <div className="teleprompter-btns">
          <button
            type="button"
            className="pip-close-btn"
            onClick={() => setScrolling((s) => !s)}
            title={scrolling ? 'Pause Auto-Scroll' : 'Resume Auto-Scroll'}
          >
            {scrolling ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <button
            type="button"
            className="pip-close-btn"
            onClick={() => {
              if (scrollRef.current) scrollRef.current.scrollTop = 0;
            }}
            title="Reset to top"
          >
            <RotateCcw size={12} />
          </button>
          <button type="button" className="pip-close-btn" onClick={onClose} title="Hide Monitor">
            <X size={12} />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="teleprompter-body">
        <pre>{text}</pre>
      </div>
    </div>
  );
});
