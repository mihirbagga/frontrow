import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  Flame,
  LogOut,
  SlidersHorizontal,
  Smartphone,
} from 'lucide-react';
import {
  STAGE_SETUPS,
  VENUE_SCENARIOS,
  type AudioFrame,
  type CameraPresetId,
  type StageSetupId,
  type VenueId,
} from '../types/wiber';
import type { UiThemeId } from '../theme/uiThemes';
import { ThemePicker } from './ThemePicker';

interface TopBarProps {
  setup: StageSetupId;
  venue: VenueId;
  cameraPreset: CameraPresetId;
  onSelectCamera: (cam: CameraPresetId) => void;
  reelsMode?: boolean;
  onToggleReels?: () => void;
  frame: AudioFrame;
  recording: boolean;
  zenMode: boolean;
  onToggleZen: () => void;
  onOpenSettings?: () => void;
  audienceOnly?: boolean;
  artistName?: string;
  currentUsername?: string;
  onOpenAuth?: () => void;
  onLogout?: () => void;
  uiTheme?: UiThemeId;
  onChangeUiTheme?: (id: UiThemeId) => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'performer', label: 'Stage POV' },
  { id: 'crowd', label: 'Crowd Cam' },
  { id: 'side', label: 'Side Stage' },
  { id: 'drone', label: 'Drone' },
  { id: 'orbit', label: 'Free Orbit' },
];

const VIBE_LABELS: Record<AudioFrame['vibe'], { label: string; badgeClass: string }> = {
  waiting: { label: 'Listening...', badgeClass: 'vibe-waiting' },
  swaying: { label: 'Swaying', badgeClass: 'vibe-swaying' },
  grooving: { label: 'Grooving', badgeClass: 'vibe-grooving' },
  hyped: { label: 'Hyped!', badgeClass: 'vibe-hyped' },
  drop: { label: 'EUPHORIC DROP', badgeClass: 'vibe-drop' },
};

const AUTO_HIDE_DELAY = 10_000; // 10 seconds

export const TopBar = memo(function TopBar({
  setup,
  venue,
  cameraPreset,
  onSelectCamera,
  reelsMode = false,
  onToggleReels,
  frame,
  recording,
  zenMode,
  onToggleZen,
  onOpenSettings,
  audienceOnly = false,
  artistName = 'FRONTROW LIVE',
  currentUsername,
  onOpenAuth,
  onLogout,
  uiTheme,
  onChangeUiTheme,
}: TopBarProps) {
  const vibeInfo = VIBE_LABELS[frame.vibe];
  const visibleCams = audienceOnly
    ? CAMERA_OPTIONS.filter((c) => c.id !== 'performer')
    : CAMERA_OPTIONS;
  const setupShort = STAGE_SETUPS.find((s) => s.id === setup)?.short ?? setup.toUpperCase();
  const venueShort = VENUE_SCENARIOS.find((v) => v.id === venue)?.short ?? venue;

  // Auto-hide for audience members only
  // Phase: 'visible' → 'hiding' (CSS fade) → 'hidden' (render revive pill)
  const [hudPhase, setHudPhase] = useState<'visible' | 'hiding' | 'hidden'>('visible');
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleHide = useCallback(() => {
    if (!audienceOnly) return;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    setHudPhase('visible');
    // After delay, start CSS fade (0.6s), then mark fully hidden
    hideTimerRef.current = setTimeout(() => {
      setHudPhase('hiding');
      fadeTimerRef.current = setTimeout(() => setHudPhase('hidden'), 650);
    }, AUTO_HIDE_DELAY);
  }, [audienceOnly]);

  const showHud = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    setHudPhase('visible');
    scheduleHide();
  }, [scheduleHide]);

  // Start timer once audience enters
  useEffect(() => {
    if (!audienceOnly) return;
    scheduleHide();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, [audienceOnly, scheduleHide]);

  // Reset timer whenever user interacts with the bar
  const handleInteraction = useCallback(() => {
    if (!audienceOnly) return;
    showHud();
  }, [audienceOnly, showHud]);

  if (zenMode) {
    return (
      <div className="zen-float-bar">
        <button
          type="button"
          className="glass-btn"
          onClick={onToggleZen}
          title="Show Studio Controls (H)"
        >
          <Eye size={16} />
          <span>Show HUD</span>
        </button>
      </div>
    );
  }

  // Audience auto-hide: show a small floating pill to restore the bar
  if (audienceOnly && hudPhase === 'hidden') {
    return (
      <div className="audience-hud-revive" aria-label="Show controls">
        <button
          type="button"
          className="audience-hud-revive-btn"
          onClick={showHud}
          title="Show controls"
        >
          <Eye size={14} />
          <span>Show HUD</span>
        </button>
      </div>
    );
  }

  return (
    <header
      className={`wiber-topbar${audienceOnly ? ' audience-topbar' : ''}${audienceOnly && hudPhase === 'hiding' ? ' is-hiding' : ''}`}
      onPointerMove={handleInteraction}
      onPointerDown={handleInteraction}
    >
      <div className="brand-cluster">
        <div
          className={`brand-logo ${frame.active ? 'is-live' : ''}`}
          style={{ transform: `scale(${1 + (frame.active ? frame.beatImpulse : 0) * 0.1})` }}
        >
          <img
            src="/frontrow-logo.svg"
            alt="FrontRow logo"
            className="brand-logo-svg"
          />
        </div>
        <div>
          <div className="brand-title" data-text="FRONTROW">FRONTROW</div>
          <div className="brand-sub">
            <span className="brand-eq" aria-hidden="true">
              {[2, 6, 10, 15, 20].map((b) => (
                <i
                  key={b}
                  style={{ transform: `scaleY(${frame.active ? 0.2 + (frame.bars[b] ?? 0) * 0.8 : 0.2})` }}
                />
              ))}
            </span>
            Perform Live · Pack the Room
          </div>
        </div>
      </div>

      {/* Compact Stage Summary Badge or Live Audience Banner */}
      {audienceOnly ? (
        <div className="pill-group" aria-label="Live Performance Info">
          <span className="pill-btn is-active" style={{ cursor: 'default' }}>
            LIVE AUDIENCE · {artistName.toUpperCase()}
          </span>
        </div>
      ) : (
        <button
          type="button"
          className="pill-group stage-summary-pill"
          onClick={onOpenSettings}
          title="Change stage name, instrument, venue, or lighting theme in Settings"
        >
          <span className="pill-btn is-active">
            <SlidersHorizontal size={13} />
            <span>
              {(artistName.trim() || 'FRONTROW LIVE')} · {setupShort} · {venueShort}
            </span>
          </span>
        </button>
      )}

      {/* Live Hype + BPM + Pitch Telemetry */}
      <div className="telemetry-panel">
        {setup !== 'standup' && (
          <>
            <div className="bpm-chip">
              <span className={`beat-dot ${frame.beatImpulse > 0.45 ? 'is-lit' : ''}`} />
              <span className="bpm-value">{frame.active ? frame.bpm : '--'}</span>
              <span className="bpm-unit">BPM</span>
            </div>

            <div className="bpm-chip pitch-chip" title="Live Pitch & Key">
              <span className="bpm-value">{frame.pitch.note}</span>
              <span className="bpm-unit">
                {frame.pitch.keyEstimate !== '--' ? frame.pitch.keyEstimate : 'KEY'}
              </span>
            </div>
          </>
        )}

        {recording && (
          <div className="rec-live-pill">
            <span className="rec-dot" />
            <span>REC</span>
          </div>
        )}

        <div className="hype-meter-wrap">
          <div className="hype-header">
            <span className="hype-label">
              <Flame size={13} />
              {setup === 'standup'
                ? frame.active
                  ? 'LIVE STAND-UP'
                  : 'AUDIENCE ENERGY'
                : frame.active
                  ? `${frame.genre.toUpperCase()} • ${frame.mood.toUpperCase()}`
                  : 'CROWD HYPE'}
            </span>
            <span className={`vibe-badge ${vibeInfo.badgeClass}`}>{vibeInfo.label}</span>
          </div>
          <div className="hype-track">
            <div
              className="hype-fill"
              style={{ width: `${Math.max(4, frame.hype)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Camera & Zen Mode */}
      <div className="right-cluster">
        <div className="pill-group compact" aria-label="Camera View">
          <Camera size={14} className="cam-icon" />
          {visibleCams.map((cam) => (
            <button
              key={cam.id}
              type="button"
              className={`pill-btn small ${cameraPreset === cam.id ? 'is-active' : ''}`}
              onClick={() => onSelectCamera(cam.id)}
            >
              {cam.label}
            </button>
          ))}
          {onToggleReels && (
            <button
              type="button"
              className={`pill-btn small ${reelsMode ? 'is-active' : ''}`}
              onClick={onToggleReels}
              title="Switch to vertical Reel framing for recording"
            >
              <Smartphone size={12} />
              <span>Reel</span>
            </button>
          )}
        </div>

        {uiTheme && onChangeUiTheme && <ThemePicker value={uiTheme} onChange={onChangeUiTheme} />}

        {currentUsername && onLogout ? (
          <button
            type="button"
            className="glass-btn user-session-pill"
            onClick={onLogout}
            title={`Signed in as @${currentUsername} — Click to switch user / sign out`}
          >
            <span>@{currentUsername}</span>
            <LogOut size={13} />
          </button>
        ) : onOpenAuth ? (
          <button
            type="button"
            className="glass-btn user-session-pill"
            onClick={onOpenAuth}
            title="Sign up or sign in to save your Backstage Pass"
          >
            <span>Claim Pass</span>
          </button>
        ) : null}

        <button
          type="button"
          className="glass-btn icon-only"
          onClick={onToggleZen}
          title="Hide HUD for pure stage view (H)"
        >
          <EyeOff size={16} />
        </button>
      </div>
    </header>
  );
});
