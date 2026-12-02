import { memo } from 'react';
import {
  AudioLines,
  ChevronDown,
  ChevronUp,
  Circle,
  Disc3,
  Drama,
  Guitar,
  Headphones,
  MessageSquare,
  Mic,
  Mic2,
  Pause,
  Piano,
  Play,
  Radio,
  Settings,
  Sliders,
  Smartphone,
  Smile,
  Sparkles,
  Square,
  Usb,
  Users,
  Video,
  VideoOff,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  LIGHT_THEMES,
  VENUE_SCENARIOS,
  type AudioFrame,
  type AudioInputDevice,
  type AudioSourceMode,
  type GrooveStyle,
  type LightThemeId,
  type MidiStatus,
  type MixerSnapshot,
  type StageSetupId,
  type VenueId,
} from '../types/wiber';

interface ControlDockProps {
  setup: StageSetupId;
  onSelectSetup: (setup: StageSetupId) => void;
  venue: VenueId;
  onSelectVenue: (venue: VenueId) => void;
  artistName: string;
  onChangeArtistName: (name: string) => void;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onCloseSettings: () => void;
  onOpenOnboarding: () => void;
  sourceMode: AudioSourceMode;
  isActive: boolean;
  micError: string | null;
  devices: AudioInputDevice[];
  selectedDeviceId: string;
  onSelectDevice: (id: string) => void;
  onStartMic: () => void;
  onStartGroove: (style?: GrooveStyle) => void;
  onStartDecks: () => void;
  onStopAudio: () => void;
  mixerOpen: boolean;
  onToggleMixerOpen: () => void;
  mixerSnapshot: MixerSnapshot | null;
  midiStatus: MidiStatus;
  onOpenMidiModal: () => void;
  grooveStyle: GrooveStyle;
  grooveBpm: number;
  onChangeGrooveStyle: (style: GrooveStyle) => void;
  onChangeGrooveBpm: (bpm: number) => void;
  inputGain: number;
  onChangeInputGain: (v: number) => void;
  crowdVolume: number;
  onChangeCrowdVolume: (v: number) => void;
  micMonitoring: boolean;
  onToggleMonitoring: () => void;
  crowdCount: number;
  visibleCrowd: number;
  onChangeCrowdCount: (count: number) => void;
  lightTheme: LightThemeId;
  onSelectTheme: (theme: LightThemeId) => void;
  onTriggerCheer: () => void;
  autoLaugh: boolean;
  onToggleAutoLaugh: () => void;
  onTriggerLaugh: () => void;
  poseActive: boolean;
  poseLoading: boolean;
  poseError: string | null;
  onTogglePose: () => void;
  studioOpen: boolean;
  onToggleStudio: () => void;
  chatOpen: boolean;
  onToggleChat: () => void;
  visualsMode: 'visuals' | 'logo';
  onToggleVisualsMode: () => void;
  roomConnected: boolean;
  roomPeerCount: number;
  onOpenRoomModal: () => void;
  recording: boolean;
  onToggleRecord: () => void;
  reelsMode?: boolean;
  onToggleReels?: () => void;
  frame: AudioFrame;
}

const GROOVE_STYLES: Array<{ id: GrooveStyle; label: string }> = [
  { id: 'house', label: 'House 124' },
  { id: 'techno', label: 'Techno 132' },
  { id: 'hiphop', label: 'Hip-Hop 94' },
  { id: 'lofi', label: 'Lo-Fi 84' },
  { id: 'metronome', label: 'Click 100' },
];

const SETUP_CHOICES: Array<{ id: StageSetupId; label: string; Icon: typeof Disc3 }> = [
  { id: 'dj', label: 'DJ', Icon: Disc3 },
  { id: 'vocal', label: 'Sing', Icon: Mic2 },
  { id: 'guitar', label: 'Guitar', Icon: Guitar },
  { id: 'piano', label: 'Piano', Icon: Piano },
  { id: 'standup', label: 'Stand-Up', Icon: Drama },
];

export const ControlDock = memo(function ControlDock({
  setup,
  onSelectSetup,
  venue,
  onSelectVenue,
  artistName,
  onChangeArtistName,
  settingsOpen,
  onToggleSettings,
  onCloseSettings,
  onOpenOnboarding,
  sourceMode,
  isActive,
  micError,
  devices,
  selectedDeviceId,
  onSelectDevice,
  onStartMic,
  onStartGroove,
  onStartDecks,
  onStopAudio,
  mixerOpen,
  onToggleMixerOpen,
  mixerSnapshot,
  midiStatus,
  onOpenMidiModal,
  grooveStyle,
  grooveBpm,
  onChangeGrooveStyle,
  onChangeGrooveBpm,
  inputGain,
  onChangeInputGain,
  crowdVolume,
  onChangeCrowdVolume,
  micMonitoring,
  onToggleMonitoring,
  crowdCount,
  visibleCrowd,
  onChangeCrowdCount,
  lightTheme,
  onSelectTheme,
  onTriggerCheer,
  autoLaugh,
  onToggleAutoLaugh,
  onTriggerLaugh,
  poseActive,
  poseLoading,
  poseError,
  onTogglePose,
  studioOpen,
  onToggleStudio,
  chatOpen,
  onToggleChat,
  visualsMode,
  onToggleVisualsMode,
  roomConnected,
  roomPeerCount,
  onOpenRoomModal,
  recording,
  onToggleRecord,
  reelsMode = false,
  onToggleReels,
  frame,
}: ControlDockProps) {
  return (
    <footer className="wiber-dock">
      {/* Settings Popover Drawer (opened via Settings gear icon) */}
      {settingsOpen && (
        <div className="dock-popover settings-popover" role="dialog" aria-label="Stage Settings">
          <div className="dock-popover-head">
            <span>Stage, Themes &amp; Audio Settings</span>
            <button
              type="button"
              className="icon-close"
              onClick={onCloseSettings}
              title="Close Settings"
            >
              <X size={14} />
            </button>
          </div>

          <div className="settings-popover-grid">
            {/* Stage Name, Instrument Setup & Themes */}
            <div className="dock-section">
              <div className="section-label">Stage Identity &amp; Setup</div>
              <div className="settings-row-inline">
                <input
                  type="text"
                  className="studio-text-input"
                  value={artistName}
                  maxLength={24}
                  placeholder="Stage name..."
                  onChange={(e) => onChangeArtistName(e.target.value)}
                />
                <button
                  type="button"
                  className="ghost-mini-btn"
                  onClick={() => {
                    onCloseSettings();
                    onOpenOnboarding();
                  }}
                  title="Open Front Setup Screen"
                >
                  Setup Page
                </button>
              </div>

              <div className="mini-pills" aria-label="Performer Setup">
                {SETUP_CHOICES.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`mini-pill ${setup === id ? 'is-active' : ''}`}
                    onClick={() => onSelectSetup(id)}
                  >
                    <Icon size={12} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <div className="section-label" style={{ marginTop: 4 }}>Venue Theme</div>
              <div className="mini-pills" aria-label="Venue Scenarios">
                {VENUE_SCENARIOS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`mini-pill ${venue === v.id ? 'is-active' : ''}`}
                    onClick={() => onSelectVenue(v.id)}
                    title={v.sub}
                  >
                    {v.short}
                  </button>
                ))}
              </div>

              <div className="section-label" style={{ marginTop: 4 }}>Lighting Palette</div>
              <div className="theme-swatches" aria-label="Stage Lighting Theme">
                {(Object.keys(LIGHT_THEMES) as LightThemeId[]).map((id) => {
                  const t = LIGHT_THEMES[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`swatch-btn ${lightTheme === id ? 'is-active' : ''}`}
                      style={{
                        background: `linear-gradient(135deg, ${t.primary}, ${t.secondary})`,
                      }}
                      title={t.label}
                      onClick={() => onSelectTheme(id)}
                    />
                  );
                })}
              </div>
            </div>

            {/* Dynamic Audio Source & Crowd Settings */}
            <div className="dock-section">
              {sourceMode === 'mic' ? (
                <>
                  <div className="section-label">Mic / Interface Settings</div>
                  <div className="mic-controls">
                    <select
                      className="studio-select"
                      value={selectedDeviceId}
                      onChange={(e) => onSelectDevice(e.target.value)}
                    >
                      <option value="">Default Audio Input</option>
                      {devices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <label className="slider-inline">
                      <AudioLines size={14} />
                      <span>Gain</span>
                      <input
                        type="range"
                        min={0.4}
                        max={3.5}
                        step={0.1}
                        value={inputGain}
                        onChange={(e) => onChangeInputGain(parseFloat(e.target.value))}
                      />
                    </label>
                    <button
                      type="button"
                      className={`ghost-mini-btn ${micMonitoring ? 'is-active' : ''}`}
                      onClick={onToggleMonitoring}
                      title="Hear your own mic/interface through speakers (use headphones to avoid feedback)"
                    >
                      <Headphones size={13} />
                      <span>{micMonitoring ? 'Mon ON' : 'Mon OFF'}</span>
                    </button>
                  </div>
                </>
              ) : sourceMode === 'decks' && setup === 'dj' ? (
                <>
                  <div className="section-label">Dual-Deck Mix Status</div>
                  <div className="decks-dock-summary">
                    <span className="deck-pill-a">
                      A: {mixerSnapshot?.deckA.playing ? '▶ ' : '❚❚ '}
                      {mixerSnapshot?.deckA.trackName ?? 'Neon Pulse'}
                    </span>
                    <span className="deck-pill-b">
                      B: {mixerSnapshot?.deckB.playing ? '▶ ' : '❚❚ '}
                      {mixerSnapshot?.deckB.trackName ?? 'Acid Warehouse'}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="section-label">Built-In Backing Groove</div>
                  <div className="groove-controls">
                    <div className="mini-pills">
                      {GROOVE_STYLES.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          className={`mini-pill ${grooveStyle === g.id ? 'is-active' : ''}`}
                          onClick={() => onChangeGrooveStyle(g.id)}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                    <label className="slider-inline">
                      <Radio size={14} />
                      <span>{grooveBpm} BPM</span>
                      <input
                        type="range"
                        min={75}
                        max={155}
                        step={1}
                        value={grooveBpm}
                        onChange={(e) => onChangeGrooveBpm(parseInt(e.target.value, 10))}
                      />
                    </label>
                  </div>
                </>
              )}

              <div className="section-label" style={{ marginTop: 4 }}>Crowd &amp; Hardware</div>
              <div className="crowd-controls">
                <label className="slider-inline" title="Max crowd capacity (grows dynamically as hype climbs)">
                  <Users size={14} />
                  <span>{visibleCrowd}/{crowdCount}</span>
                  <input
                    type="range"
                    min={25}
                    max={220}
                    step={5}
                    value={crowdCount}
                    onChange={(e) => onChangeCrowdCount(parseInt(e.target.value, 10))}
                  />
                </label>

                <label className="slider-inline">
                  <Volume2 size={14} />
                  <span>Crowd FX</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={crowdVolume}
                    onChange={(e) => onChangeCrowdVolume(parseFloat(e.target.value))}
                  />
                </label>

                {setup === 'dj' && (
                  <button
                    type="button"
                    className={`ghost-mini-btn ${midiStatus.connected ? 'is-active' : ''}`}
                    onClick={onOpenMidiModal}
                    title="Connect Pioneer DDJ-FLX4 or any USB MIDI controller"
                  >
                    <Usb size={13} />
                    <span>
                      {midiStatus.devices.length > 0
                        ? midiStatus.devices[0].name.slice(0, 12)
                        : midiStatus.connected
                          ? 'MIDI Ready'
                          : 'Rekordbox / MIDI'}
                    </span>
                  </button>
                )}
              </div>

              <div className="section-label" style={{ marginTop: 4 }}>Stage Extras</div>
              <div className="mini-pills">
                <button
                  type="button"
                  className={`ghost-mini-btn ${visualsMode === 'logo' ? 'is-active' : ''}`}
                  onClick={onToggleVisualsMode}
                >
                  <Sparkles size={13} />
                  <span>{visualsMode === 'visuals' ? 'Screen: Visuals' : 'Screen: Logo'}</span>
                </button>

                <button
                  type="button"
                  className={`ghost-mini-btn ${poseActive ? 'is-active' : ''}`}
                  onClick={onTogglePose}
                  disabled={poseLoading}
                >
                  {poseActive ? <Video size={13} /> : <VideoOff size={13} />}
                  <span>{poseLoading ? 'Pose...' : poseActive ? 'Pose ON' : 'Pose Cam'}</span>
                </button>

                <button
                  type="button"
                  className={`ghost-mini-btn ${studioOpen ? 'is-active' : ''}`}
                  onClick={() => {
                    onToggleStudio();
                    onCloseSettings();
                  }}
                >
                  <Wand2 size={13} />
                  <span>Artist Studio &amp; FX</span>
                </button>

                <button
                  type="button"
                  className={`ghost-mini-btn ${recording ? 'is-active' : ''}`}
                  onClick={onToggleRecord}
                >
                  {recording ? <Square size={12} /> : <Circle size={12} />}
                  <span>{recording ? 'Stop Recording' : reelsMode ? 'Record Reel' : 'Record Set'}</span>
                </button>

                {onToggleReels && (
                  <button
                    type="button"
                    className={`ghost-mini-btn ${reelsMode ? 'is-active' : ''}`}
                    onClick={onToggleReels}
                    title="Frame stage in vertical Reel view"
                  >
                    <Smartphone size={13} />
                    <span>{reelsMode ? 'Reel: ON' : 'Reel'}</span>
                  </button>
                )}

                {setup === 'standup' && (
                  <button
                    type="button"
                    className={`ghost-mini-btn ${autoLaugh ? 'is-active' : ''}`}
                    onClick={onToggleAutoLaugh}
                    title="Auto-detect punchline pauses & vocal cadence to trigger audience laughs"
                  >
                    <Smile size={13} />
                    <span>{autoLaugh ? 'Auto-Laugh: ON' : 'Auto-Laugh: OFF'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Minimalist Floating Pill Bar */}
      <div className="dock-pill-bar">
        <div className="dock-mini-eq" aria-hidden="true">
          {[1, 4, 8, 12, 16, 20].map((barIdx) => {
            const val = frame.bars[barIdx] ?? 0;
            const pct = Math.max(18, Math.round(Math.min(1, Math.pow(Math.max(0, val), 0.65)) * 100));
            return <span key={barIdx} style={{ height: `${pct}%` }} />;
          })}
        </div>

        <button
          type="button"
          className={`dock-pill-btn ${sourceMode === 'mic' && isActive ? 'is-live' : ''}`}
          onClick={sourceMode === 'mic' && isActive ? onStopAudio : onStartMic}
          title={
            setup === 'dj'
              ? 'Use Live Audio Interface / Rekordbox Line-In'
              : 'Go Mic Live for Singing, Guitar, Piano or Stand-Up'
          }
        >
          <Mic size={13} />
          <span>
            {setup === 'dj'
              ? sourceMode === 'mic' && isActive
                ? 'Audio In Live'
                : 'Audio In'
              : 'Mic Live'}
          </span>
        </button>

        <button
          type="button"
          className={`dock-pill-btn ${sourceMode === 'groove' && isActive ? 'is-live' : ''}`}
          onClick={() => (sourceMode === 'groove' && isActive ? onStopAudio() : onStartGroove())}
          title="Play or Pause Built-In Backing Beat"
        >
          {sourceMode === 'groove' && isActive ? <Pause size={13} /> : <Play size={13} />}
          <span>{sourceMode === 'groove' && isActive ? 'Pause Beat' : 'Backing Beat'}</span>
        </button>

        {setup === 'dj' && (
          <button
            type="button"
            className={`dock-pill-btn ${sourceMode === 'decks' ? 'is-live' : ''}`}
            onClick={onStartDecks}
            title="Switch to Built-In Dual-Deck DJ Mixer"
          >
            <Disc3 size={13} />
            <span>Built-In Decks</span>
          </button>
        )}

        {setup === 'dj' && sourceMode === 'decks' && (
          <button
            type="button"
            className={`dock-pill-btn ${mixerOpen ? 'is-active' : ''}`}
            onClick={onToggleMixerOpen}
            title="Show or collapse Built-In Dual-Deck Console"
          >
            <Sliders size={13} />
            <span>{mixerOpen ? 'Hide Decks' : 'Deck Console'}</span>
          </button>
        )}

        <span className="dock-sep" aria-hidden="true" />

        <button
          type="button"
          className="dock-pill-btn"
          onClick={onTriggerCheer}
          title={setup === 'standup' ? 'Trigger applause & roar' : 'Trigger a crowd cheer burst'}
        >
          <Sparkles size={13} />
          <span>{setup === 'standup' ? 'Applause' : 'Cheer'}</span>
        </button>

        {setup === 'standup' && (
          <button
            type="button"
            className="dock-pill-btn"
            onClick={onTriggerLaugh}
            title="Test audience laugh burst"
          >
            <Smile size={13} />
            <span>Laugh</span>
          </button>
        )}

        <button
          type="button"
          className={`dock-pill-btn ${chatOpen ? 'is-active' : ''}`}
          onClick={onToggleChat}
          title="Toggle Fan Chat"
        >
          <MessageSquare size={13} />
          <span>Chat</span>
        </button>

        <button
          type="button"
          className={`dock-pill-btn ${roomConnected ? 'is-live-cam' : ''}`}
          onClick={onOpenRoomModal}
          title="Open Live Room"
        >
          <Radio size={13} />
          <span>{roomConnected ? `Live (${roomPeerCount + 1})` : 'Live Room'}</span>
        </button>

        <button
          type="button"
          className={`dock-pill-btn ${recording ? 'is-recording' : ''}`}
          onClick={onToggleRecord}
          title={
            recording
              ? 'Stop recording & open video preview'
              : reelsMode
                ? 'Record vertical Reel of stage & crowd'
                : 'Record full 3D stage, crowd & audio'
          }
        >
          {recording ? <Square size={11} /> : <Circle size={11} />}
          <span>{recording ? 'Stop Rec' : reelsMode ? 'Rec Reel' : 'Record'}</span>
        </button>

        <span className="dock-sep" aria-hidden="true" />

        <button
          type="button"
          className={`dock-pill-btn ${settingsOpen ? 'is-active' : ''}`}
          onClick={onToggleSettings}
          title="Stage Name, Themes, Instrument, Sound, Pose & Studio Settings"
        >
          <Settings size={14} />
          <span>Settings</span>
          {settingsOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        </button>
      </div>

      {(micError || poseError) && (
        <div className="error-hint dock-error-toast">{micError ?? poseError}</div>
      )}
    </footer>
  );
});
