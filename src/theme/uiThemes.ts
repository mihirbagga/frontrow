/**
 * UI theme config — the look of the HUD (panels, buttons, meters, overlays).
 * Independent of the 3D stage lighting themes in types/wiber.ts.
 *
 * To add a theme: copy an entry, give it a new id, and change the colors.
 * Every value maps 1:1 to a CSS custom property used by src/bling.css.
 */

export type UiThemeId = 'disco' | 'midnight-gold' | 'sunset-vinyl' | 'electric-lime' | 'neon-noir';

export interface UiThemePalette {
  bg: string;
  text: string;
  muted: string;
  /** Main highlight: active buttons, meters, logo */
  accent: string;
  /** Support color: hover, secondary chrome */
  accent2: string;
  /** Cool counterpoint: "live" states, deck A */
  accent3: string;
  /** Extra accents used in pads / gradients */
  accent4: string;
  accent5: string;
  accent6: string;
  /** Text drawn on top of the accent chrome */
  onAccent: string;
  surfaceHi: string;
  surfaceLo: string;
  surfaceSunk: string;
  inputBg: string;
  panelBg: string;
  /** Glossy fill for active buttons */
  chromeAccent: string;
  /** Glossy fill for secondary buttons / deck B */
  chromeAccent2: string;
  /** Animated rim + hype meter gradient */
  rainbow: string;
}

export interface UiTheme {
  id: UiThemeId;
  label: string;
  vibe: string;
  /** Three swatch colors for the picker preview */
  preview: [string, string, string];
  palette: UiThemePalette;
}

export const UI_THEMES: UiTheme[] = [
  {
    id: 'disco',
    label: 'Disco Bling',
    vibe: 'Gold chrome, hot pink & rainbow — maximum party',
    preview: ['#0b0118', '#ffd447', '#ff2bd6'],
    palette: {
      bg: '#0b0118',
      text: '#fff6fd',
      muted: '#cdb8ea',
      accent: '#ffd447',
      accent2: '#ff2bd6',
      accent3: '#2de2e6',
      accent4: '#a46bff',
      accent5: '#b6ff3b',
      accent6: '#ff8a3d',
      onAccent: '#2a0a00',
      surfaceHi: 'rgba(70, 20, 110, 0.75)',
      surfaceLo: 'rgba(34, 6, 62, 0.85)',
      surfaceSunk: 'rgba(10, 2, 24, 0.55)',
      inputBg: 'rgba(14, 2, 30, 0.9)',
      panelBg: 'linear-gradient(155deg, rgba(56, 14, 96, 0.82) 0%, rgba(22, 4, 46, 0.88) 55%, rgba(70, 8, 78, 0.84) 100%)',
      chromeAccent: 'linear-gradient(180deg, #fffbe0 0%, #ffe27a 26%, #ffc93c 50%, #ff9f1c 76%, #ffe08a 100%)',
      chromeAccent2: 'linear-gradient(180deg, #ffe1f8 0%, #ff7ae5 32%, #ff2bd6 60%, #b5179e 100%)',
      rainbow: 'linear-gradient(90deg, #ffd447, #ff8a3d, #ff2bd6, #a46bff, #2de2e6, #b6ff3b, #ffd447)',
    },
  },
  {
    id: 'midnight-gold',
    label: 'Midnight Gold',
    vibe: 'Near-black ink with warm gold — premium VIP club',
    preview: ['#0e0d12', '#f5c451', '#f4f1ea'],
    palette: {
      bg: '#0e0d12',
      text: '#f7f3ea',
      muted: '#b3ab9c',
      accent: '#f5c451',
      accent2: '#e8d9b5',
      accent3: '#ffe8b0',
      accent4: '#c9a227',
      accent5: '#fff4d6',
      accent6: '#e8a13a',
      onAccent: '#1f1503',
      surfaceHi: 'rgba(46, 42, 36, 0.8)',
      surfaceLo: 'rgba(22, 20, 18, 0.88)',
      surfaceSunk: 'rgba(6, 6, 8, 0.6)',
      inputBg: 'rgba(10, 9, 12, 0.92)',
      panelBg: 'linear-gradient(160deg, rgba(30, 28, 26, 0.86) 0%, rgba(14, 13, 18, 0.9) 60%, rgba(34, 28, 18, 0.86) 100%)',
      chromeAccent: 'linear-gradient(180deg, #fff8e1 0%, #f9dc8c 28%, #f5c451 52%, #c9952a 80%, #f2d98e 100%)',
      chromeAccent2: 'linear-gradient(180deg, #ffffff 0%, #efe7d4 45%, #cfc2a3 100%)',
      rainbow: 'linear-gradient(90deg, #8a6a1c, #f5c451, #fff4d6, #f5c451, #c9a227, #8a6a1c)',
    },
  },
  {
    id: 'sunset-vinyl',
    label: 'Sunset Vinyl',
    vibe: 'Coral, peach & magenta — warm retro record-store',
    preview: ['#1a1016', '#ff6b5a', '#ffb38a'],
    palette: {
      bg: '#1a1016',
      text: '#fff3ec',
      muted: '#d6b3a6',
      accent: '#ff6b5a',
      accent2: '#ff2e7e',
      accent3: '#ffb38a',
      accent4: '#c2416e',
      accent5: '#ffd29a',
      accent6: '#ff9a5a',
      onAccent: '#2b0a05',
      surfaceHi: 'rgba(80, 34, 40, 0.78)',
      surfaceLo: 'rgba(40, 18, 24, 0.88)',
      surfaceSunk: 'rgba(16, 6, 10, 0.6)',
      inputBg: 'rgba(22, 9, 14, 0.92)',
      panelBg: 'linear-gradient(160deg, rgba(68, 26, 36, 0.84) 0%, rgba(30, 14, 22, 0.9) 55%, rgba(80, 36, 30, 0.84) 100%)',
      chromeAccent: 'linear-gradient(180deg, #ffe4dc 0%, #ff9d8f 30%, #ff6b5a 55%, #d9432f 82%, #ffb3a4 100%)',
      chromeAccent2: 'linear-gradient(180deg, #ffd6e6 0%, #ff6fa6 35%, #ff2e7e 62%, #b3165a 100%)',
      rainbow: 'linear-gradient(90deg, #ff2e7e, #ff6b5a, #ff9a5a, #ffd29a, #ffb38a, #ff6b5a, #ff2e7e)',
    },
  },
  {
    id: 'electric-lime',
    label: 'Electric Lime',
    vibe: 'Graphite with acid lime & cyan — techno rave',
    preview: ['#111315', '#c6ff3d', '#22e3ff'],
    palette: {
      bg: '#111315',
      text: '#f2f5f0',
      muted: '#9aa3ad',
      accent: '#c6ff3d',
      accent2: '#22e3ff',
      accent3: '#7cff6b',
      accent4: '#5b6670',
      accent5: '#e6ffa8',
      accent6: '#00b3ff',
      onAccent: '#0d1400',
      surfaceHi: 'rgba(44, 50, 54, 0.8)',
      surfaceLo: 'rgba(22, 25, 28, 0.9)',
      surfaceSunk: 'rgba(6, 8, 9, 0.6)',
      inputBg: 'rgba(10, 12, 13, 0.92)',
      panelBg: 'linear-gradient(160deg, rgba(34, 38, 42, 0.86) 0%, rgba(16, 18, 20, 0.92) 60%, rgba(26, 34, 30, 0.86) 100%)',
      chromeAccent: 'linear-gradient(180deg, #f4ffd6 0%, #dcff85 30%, #c6ff3d 55%, #8fc41a 82%, #e2ff9e 100%)',
      chromeAccent2: 'linear-gradient(180deg, #d9fbff 0%, #7aefff 35%, #22e3ff 62%, #0a9cb8 100%)',
      rainbow: 'linear-gradient(90deg, #22e3ff, #7cff6b, #c6ff3d, #e6ffa8, #c6ff3d, #22e3ff)',
    },
  },
  {
    id: 'neon-noir',
    label: 'Neon Noir',
    vibe: 'True black, hot pink & cyan — strict synthwave',
    preview: ['#08080a', '#ff2d8a', '#22e3ff'],
    palette: {
      bg: '#08080a',
      text: '#f5f5f7',
      muted: '#a1a1aa',
      accent: '#ff2d8a',
      accent2: '#22e3ff',
      accent3: '#22e3ff',
      accent4: '#b14bff',
      accent5: '#ff7ab8',
      accent6: '#ff5c5c',
      onAccent: '#ffffff',
      surfaceHi: 'rgba(36, 36, 42, 0.8)',
      surfaceLo: 'rgba(16, 16, 20, 0.9)',
      surfaceSunk: 'rgba(0, 0, 0, 0.6)',
      inputBg: 'rgba(6, 6, 8, 0.94)',
      panelBg: 'linear-gradient(160deg, rgba(22, 22, 28, 0.88) 0%, rgba(8, 8, 10, 0.92) 60%, rgba(26, 14, 24, 0.88) 100%)',
      chromeAccent: 'linear-gradient(180deg, #ffc2dd 0%, #ff6aac 32%, #ff2d8a 58%, #b8125c 100%)',
      chromeAccent2: 'linear-gradient(180deg, #d4faff 0%, #6cecff 35%, #22e3ff 62%, #0a8aa3 100%)',
      rainbow: 'linear-gradient(90deg, #ff2d8a, #b14bff, #22e3ff, #b14bff, #ff2d8a)',
    },
  },
];

export const DEFAULT_UI_THEME: UiThemeId = 'midnight-gold';
const STORAGE_KEY = 'frontrow_ui_theme_v2';

function hexToRgbTriplet(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function getUiTheme(id: UiThemeId): UiTheme {
  return (
    UI_THEMES.find((t) => t.id === id) ??
    UI_THEMES.find((t) => t.id === DEFAULT_UI_THEME) ??
    UI_THEMES[0]
  );
}

/** Writes the theme's palette onto <html> as CSS custom properties. */
export function applyUiTheme(id: UiThemeId): void {
  const { palette: p } = getUiTheme(id);
  const root = document.documentElement;
  const vars: Record<string, string> = {
    '--bg': p.bg,
    '--text': p.text,
    '--muted': p.muted,
    '--accent': p.accent,
    '--accent-rgb': hexToRgbTriplet(p.accent),
    '--accent-2': p.accent2,
    '--accent-2-rgb': hexToRgbTriplet(p.accent2),
    '--accent-3': p.accent3,
    '--accent-3-rgb': hexToRgbTriplet(p.accent3),
    '--accent-4': p.accent4,
    '--accent-4-rgb': hexToRgbTriplet(p.accent4),
    '--accent-5': p.accent5,
    '--accent-5-rgb': hexToRgbTriplet(p.accent5),
    '--accent-6': p.accent6,
    '--on-accent': p.onAccent,
    '--surface-hi': p.surfaceHi,
    '--surface-lo': p.surfaceLo,
    '--surface-sunk': p.surfaceSunk,
    '--input-bg': p.inputBg,
    '--panel-bg': p.panelBg,
    '--chrome-gold': p.chromeAccent,
    '--chrome-pink': p.chromeAccent2,
    '--rainbow': p.rainbow,
  };
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  root.dataset.uiTheme = id;
}

export function loadUiTheme(): UiThemeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as UiThemeId | null;
    if (saved && UI_THEMES.some((t) => t.id === saved)) return saved;
  } catch {
    // storage unavailable (private mode) — fall back to default
  }
  return DEFAULT_UI_THEME;
}

export function saveUiTheme(id: UiThemeId): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // ignore
  }
}

export function nextUiTheme(id: UiThemeId): UiThemeId {
  const i = UI_THEMES.findIndex((t) => t.id === id);
  return UI_THEMES[(i + 1) % UI_THEMES.length].id;
}
