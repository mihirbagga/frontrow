import { useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Eye,
  Flame,
  Lightbulb,
  Music,
  ScrollText,
  Sparkles,
  Trash2,
  Tv,
  Upload,
  User,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  VENUE_SCENARIOS,
  type AudioFrame,
  type CrowdDifficulty,
  type StageFxType,
  type VenueId,
} from '../types/wiber';

interface ArtistStudioPanelProps {
  open: boolean;
  onClose: () => void;
  frame: AudioFrame;
  venue: VenueId;
  onSelectVenue: (v: VenueId) => void;
  difficulty: CrowdDifficulty;
  onSelectDifficulty: (d: CrowdDifficulty) => void;
  lighterMode: boolean;
  onToggleLighterMode: () => void;
  dynamicGrowth: boolean;
  onToggleDynamicGrowth: () => void;
  visibleCrowd: number;
  artistName: string;
  onChangeArtistName: (name: string) => void;
  stageLogo: string | null;
  onChangeStageLogo: (dataUrl: string | null) => void;
  onPreviewLogo: () => void;
  facePhoto: string | null;
  onChangeFacePhoto: (dataUrl: string | null) => void;
  onPreviewAvatar: () => void;
  onTriggerFx: (fx: StageFxType) => void;
  onResetKey: () => void;
  prompterOpen: boolean;
  onTogglePrompter: () => void;
  prompterText: string;
  onChangePrompterText: (txt: string) => void;
  prompterSpeed: number;
  onChangePrompterSpeed: (spd: number) => void;
}

const DIFFICULTIES: Array<{ id: CrowdDifficulty; label: string; desc: string }> = [
  { id: 'festival', label: 'Festival Hype', desc: 'Fast energy climb' },
  { id: 'standard', label: 'Club Standard', desc: 'Balanced crowd' },
  { id: 'tough', label: 'Tough Crowd', desc: 'Earn every cheer' },
];

const PROMPTER_TEMPLATES: Array<{ label: string; text: string }> = [
  {
    label: 'Acoustic Ballad (C)',
    text: `[VERSE 1]
C                   G
City lights fading in the rearview
Am                  F
Every chord echoes what we came through
C                   G
Hold that note right before the chorus
F                   G
Turn the crowd lights up and sing with me...

[CHORUS]
C         G        Am        F
Hands up high, we own tonight!`,
  },
  {
    label: '12-Bar Blues (A)',
    text: `[12-BAR BLUES IN A]
| A7   | A7   | A7   | A7   |
| D7   | D7   | A7   | A7   |
| E7   | D7   | A7   | E7   |

Tip: Solo with A Minor Pentatonic (A C D E G)`,
  },
  {
    label: 'Vocal Warmup',
    text: `[VOCAL WARMUP]
1. Lip trills: C4 -> G4 -> C5 (steady breath)
2. "Mee-May-Mah-Moh-Moo" on 5-note scale
3. Chest-to-head mix: Hold A4 steady
4. Chorus belt: Project toward the back row!`,
  },
  {
    label: 'DJ Set Cue Sheet',
    text: `[LIVE DJ SET PLAN]
01. Intro Groove (124 BPM) - tease highs
02. Cut LOW EQ at bar 16 -> Riser FX
03. Slam Deck B bass on beat 1 (DROP!)
04. Vinyl scratch fill into breakdown`,
  },
];

export function ArtistStudioPanel({
  open,
  onClose,
  frame,
  venue,
  onSelectVenue,
  difficulty,
  onSelectDifficulty,
  lighterMode,
  onToggleLighterMode,
  dynamicGrowth,
  onToggleDynamicGrowth,
  visibleCrowd,
  artistName,
  onChangeArtistName,
  stageLogo,
  onChangeStageLogo,
  onPreviewLogo,
  facePhoto,
  onChangeFacePhoto,
  onPreviewAvatar,
  onTriggerFx,
  onResetKey,
  prompterOpen,
  onTogglePrompter,
  prompterText,
  onChangePrompterText,
  prompterSpeed,
  onChangePrompterSpeed,
}: ArtistStudioPanelProps) {
  const [tab, setTab] = useState<'stage' | 'tuner' | 'prompter'>('stage');
  const [snapping, setSnapping] = useState(false);
  const [faceError, setFaceError] = useState<string | null>(null);
  const faceInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const processSquareUpload = (
    e: ChangeEvent<HTMLInputElement>,
    onDone: (url: string) => void,
    mime: 'image/jpeg' | 'image/png',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFaceError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) * 0.5;
        const sy = (img.height - side) * 0.5;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        onDone(canvas.toDataURL(mime, 0.88));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSnapSelfie = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setFaceError('Webcam capture is not supported in this browser.');
      return;
    }
    setFaceError(null);
    setSnapping(true);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 250));

      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 480;
        const side = Math.min(vw, vh);
        const sx = (vw - side) * 0.5;
        const sy = (vh - side) * 0.5;
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, sx, sy, side, side, 0, 0, size, size);
        onChangeFacePhoto(canvas.toDataURL('image/jpeg', 0.88));
      }
    } catch (err) {
      setFaceError(err instanceof Error ? err.message : 'Could not access webcam.');
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      setSnapping(false);
    }
  };

  const centsOffset = Math.max(-50, Math.min(50, frame.pitch.cents));
  const inTune = frame.pitch.note !== '--' && Math.abs(centsOffset) <= 12;

  return (
    <aside className="artist-studio-panel" aria-label="Artist Studio Tools">
      <div className="studio-panel-header">
        <div className="studio-tabs">
          <button
            type="button"
            className={`studio-tab ${tab === 'stage' ? 'is-active' : ''}`}
            onClick={() => setTab('stage')}
          >
            <Sparkles size={13} />
            <span>Stage &amp; FX</span>
          </button>
          <button
            type="button"
            className={`studio-tab ${tab === 'tuner' ? 'is-active' : ''}`}
            onClick={() => setTab('tuner')}
          >
            <Music size={13} />
            <span>Pitch &amp; Key</span>
          </button>
          <button
            type="button"
            className={`studio-tab ${tab === 'prompter' ? 'is-active' : ''}`}
            onClick={() => setTab('prompter')}
          >
            <ScrollText size={13} />
            <span>Lyrics / Chords</span>
          </button>
        </div>

        <button type="button" className="pip-close-btn" onClick={onClose} title="Close Studio Panel">
          <X size={14} />
        </button>
      </div>

      {tab === 'stage' && (
        <div className="studio-panel-body">
          <div className="studio-field">
            <label className="studio-sub-label">Stage Name (Live 3D LED Banner)</label>
            <input
              type="text"
              className="studio-text-input"
              maxLength={16}
              value={artistName}
              onChange={(e) => onChangeArtistName(e.target.value)}
              placeholder="FRONTROW LIVE"
            />
          </div>

          <div className="studio-field">
            <div className="studio-sub-label">Stage / Artist Logo (Main LED Wall &amp; Banner)</div>
            <div className="face-upload-row">
              <div className="face-thumb">
                {stageLogo ? <img src={stageLogo} alt="Stage logo" /> : <Sparkles size={18} />}
              </div>

              <div className="face-btn-group">
                <button
                  type="button"
                  className="ghost-mini-btn"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <Upload size={12} />
                  <span>Upload Logo</span>
                </button>

                {stageLogo && (
                  <>
                    <button
                      type="button"
                      className="ghost-mini-btn is-active"
                      onClick={onPreviewLogo}
                      title="Show your logo on the main club LED screen"
                    >
                      <Eye size={12} />
                      <span>Preview LED</span>
                    </button>
                    <button
                      type="button"
                      className="ghost-mini-btn"
                      onClick={() => onChangeStageLogo(null)}
                      title="Remove stage logo"
                    >
                      <Trash2 size={12} />
                    </button>
                  </>
                )}
              </div>

              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => processSquareUpload(e, onChangeStageLogo, 'image/png')}
              />
            </div>
          </div>

          <div className="studio-field">
            <div className="studio-sub-label">Avatar Face Picture (Crowd / Side Cam)</div>
            <div className="face-upload-row">
              <div className="face-thumb">
                {facePhoto ? (
                  <img src={facePhoto} alt="Avatar face" />
                ) : (
                  <User size={20} />
                )}
              </div>

              <div className="face-btn-group">
                <button
                  type="button"
                  className="ghost-mini-btn"
                  onClick={() => faceInputRef.current?.click()}
                >
                  <Upload size={12} />
                  <span>Upload Photo</span>
                </button>

                <button
                  type="button"
                  className="ghost-mini-btn"
                  onClick={() => void handleSnapSelfie()}
                  disabled={snapping}
                >
                  <Camera size={12} />
                  <span>{snapping ? 'Snapping...' : 'Snap Selfie'}</span>
                </button>

                {facePhoto && (
                  <>
                    <button
                      type="button"
                      className="ghost-mini-btn is-active"
                      onClick={onPreviewAvatar}
                      title="Switch to Crowd Cam to see your face on stage"
                    >
                      <Eye size={12} />
                      <span>See on Stage</span>
                    </button>
                    <button
                      type="button"
                      className="ghost-mini-btn"
                      onClick={() => onChangeFacePhoto(null)}
                      title="Remove face picture"
                    >
                      <Trash2 size={12} />
                    </button>
                  </>
                )}
              </div>

              <input
                ref={faceInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => processSquareUpload(e, onChangeFacePhoto, 'image/jpeg')}
              />
            </div>
            {faceError && <div className="error-hint">{faceError}</div>}
          </div>

          <div className="studio-field">
            <div className="studio-sub-label">Venue Environment</div>
            <div className="venue-grid">
              {VENUE_SCENARIOS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`venue-card ${venue === v.id ? 'is-active' : ''}`}
                  onClick={() => onSelectVenue(v.id)}
                >
                  <strong>{v.label}</strong>
                  <span>{v.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="studio-field">
            <div className="studio-sub-label">Crowd Difficulty &amp; Atmosphere</div>
            <div className="diff-row">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`diff-btn ${difficulty === d.id ? 'is-active' : ''}`}
                  onClick={() => onSelectDifficulty(d.id)}
                  title={d.desc}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`lighter-toggle-btn ${dynamicGrowth ? 'is-on' : ''}`}
              onClick={onToggleDynamicGrowth}
            >
              <span>
                {dynamicGrowth
                  ? `Dynamic Crowd Growth ON (${visibleCrowd} fans in venue)`
                  : `Dynamic Growth OFF (Fixed ${visibleCrowd} fans)`}
              </span>
            </button>
            <button
              type="button"
              className={`lighter-toggle-btn ${lighterMode ? 'is-on' : ''}`}
              onClick={onToggleLighterMode}
            >
              <Lightbulb size={14} />
              <span>{lighterMode ? 'Phone Flashlights ON (Ballad Sway)' : 'Phone Flashlights / Lighter Wave'}</span>
            </button>
          </div>

          <div className="studio-field">
            <div className="studio-sub-label">
              Listening AI: {frame.genre.toUpperCase()} • {frame.mood.toUpperCase()}
            </div>
            <div className="studio-sub-label">Stage Pyrotechnics &amp; FX (Keys 1–5)</div>
            <div className="fx-canon-row">
              <button type="button" className="canon-btn" onClick={() => onTriggerFx('cryo')}>
                <Wind size={13} />
                <span>[1] CO₂ Cryo</span>
              </button>
              <button type="button" className="canon-btn" onClick={() => onTriggerFx('confetti')}>
                <Sparkles size={13} />
                <span>[2] Confetti</span>
              </button>
              <button type="button" className="canon-btn" onClick={() => onTriggerFx('strobe')}>
                <Zap size={13} />
                <span>[3] Strobe</span>
              </button>
              <button type="button" className="canon-btn" onClick={() => onTriggerFx('cheer')}>
                <Sparkles size={13} />
                <span>[4] Cheer</span>
              </button>
              <button type="button" className="canon-btn" onClick={() => onTriggerFx('fire')}>
                <Flame size={13} />
                <span>[5] Fire Pyro</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'tuner' && (
        <div className="studio-panel-body">
          <div className="tuner-card">
            <div className="tuner-note-row">
              <div>
                <div className="tuner-caption">DETECTED NOTE</div>
                <div className={`tuner-note ${inTune ? 'is-intune' : ''}`}>
                  {frame.pitch.note}
                </div>
              </div>
              <div className="tuner-meta">
                <div>{frame.pitch.freq > 0 ? `${frame.pitch.freq} Hz` : '-- Hz'}</div>
                <div>
                  {frame.pitch.note !== '--'
                    ? `${centsOffset >= 0 ? '+' : ''}${centsOffset} cents`
                    : 'Play or sing a note'}
                </div>
              </div>
            </div>

            <div className="tuner-meter-track">
              <div className="tuner-center-line" />
              <div
                className={`tuner-needle ${inTune ? 'is-intune' : ''}`}
                style={{
                  left: `${50 + centsOffset * 0.9}%`,
                  opacity: frame.pitch.note === '--' ? 0.25 : 1,
                }}
              />
            </div>

            <div className="key-row">
              <div>
                <span className="tuner-caption">ESTIMATED KEY: </span>
                <strong className="key-value">{frame.pitch.keyEstimate}</strong>
              </div>
              <button type="button" className="ghost-mini-btn" onClick={onResetKey}>
                Reset Key
              </button>
            </div>
          </div>

          <div className="beat-bar-card">
            <div className="studio-sub-label">Visual 4-Beat Bar Pulse</div>
            <div className="beat-dots-row">
              {[1, 2, 3, 4].map((b) => (
                <div
                  key={b}
                  className={`bar-beat-pill ${
                    frame.active && frame.beatCount === b ? 'is-hit' : ''
                  } ${b === 1 ? 'is-one' : ''}`}
                >
                  {b}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'prompter' && (
        <div className="studio-panel-body">
          <div className="prompter-controls-row">
            <button
              type="button"
              className={`action-btn ${prompterOpen ? 'is-live' : ''}`}
              onClick={onTogglePrompter}
            >
              <Tv size={14} />
              <span>{prompterOpen ? 'Hide Stage Monitor' : 'Show On Stage'}</span>
            </button>

            <label className="slider-inline">
              <span>Scroll {prompterSpeed}</span>
              <input
                type="range"
                min={0}
                max={40}
                step={2}
                value={prompterSpeed}
                onChange={(e) => onChangePrompterSpeed(parseInt(e.target.value, 10))}
              />
            </label>
          </div>

          <div className="prompter-templates">
            {PROMPTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                className="mini-pill"
                onClick={() => onChangePrompterText(tpl.text)}
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <textarea
            className="prompter-textarea"
            rows={7}
            value={prompterText}
            onChange={(e) => onChangePrompterText(e.target.value)}
            placeholder="Paste lyrics, chords, or setlist notes here..."
          />
        </div>
      )}
    </aside>
  );
}
