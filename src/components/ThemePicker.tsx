import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { UI_THEMES, type UiThemeId } from '../theme/uiThemes';

interface ThemePickerProps {
  value: UiThemeId;
  onChange: (id: UiThemeId) => void;
}

/** Compact top-bar button + popover so the artist can restyle the HUD mid-set (shortcut: T). */
export function ThemePicker({ value, onChange }: ThemePickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div className="theme-picker" ref={ref}>
      <button
        type="button"
        className="glass-btn icon-only"
        onClick={() => setOpen((v) => !v)}
        title="UI color theme (T to cycle)"
        aria-expanded={open}
      >
        <Palette size={16} />
      </button>
      {open && (
        <div className="theme-picker-pop" role="listbox" aria-label="UI color theme">
          <div className="theme-picker-title">Stage Look</div>
          {UI_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="option"
              aria-selected={t.id === value}
              className={`theme-option ${t.id === value ? 'is-active' : ''}`}
              onClick={() => onChange(t.id)}
            >
              <span className="theme-option-swatch" aria-hidden="true">
                {t.preview.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
              <span className="theme-option-text">
                <strong>{t.label}</strong>
                <span>{t.vibe}</span>
              </span>
              {t.id === value && <Check size={14} className="theme-option-check" />}
            </button>
          ))}
          <div className="theme-picker-hint">Press T to cycle while performing</div>
        </div>
      )}
    </div>
  );
}
