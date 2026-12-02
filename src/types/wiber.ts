export type StageSetupId = 'dj' | 'vocal' | 'guitar' | 'piano' | 'standup';

export type CameraPresetId = 'performer' | 'crowd' | 'side' | 'drone' | 'orbit';

export type LightThemeId = 'neon' | 'sunset' | 'underground' | 'jazz';

export type AudioSourceMode = 'mic' | 'groove' | 'decks';

export type GrooveStyle = 'house' | 'techno' | 'hiphop' | 'lofi' | 'metronome';

export type VenueId =
  | 'dayafterland'
  | 'beach'
  | 'sundowner'
  | 'club'
  | 'lounge'
  | 'boiler360'
  | 'auditorium';

export const VENUE_SCENARIOS: Array<{
  id: VenueId;
  label: string;
  short: string;
  sub: string;
  defaultTheme: LightThemeId;
}> = [
  {
    id: 'dayafterland',
    label: 'FrontRow Arena',
    short: 'FrontRow Arena',
    sub: 'Fantasy mainstage & fireworks',
    defaultTheme: 'neon',
  },
  {
    id: 'beach',
    label: 'Beach Party',
    short: 'Beach Party',
    sub: 'Ocean, palms & golden sand',
    defaultTheme: 'sunset',
  },
  {
    id: 'sundowner',
    label: 'Sundowner Rooftop',
    short: 'Sundowner',
    sub: 'Golden-hour skyline & sun',
    defaultTheme: 'sunset',
  },
  {
    id: 'club',
    label: 'Neon Club',
    short: 'Club',
    sub: 'Bright trusses & laser rig',
    defaultTheme: 'neon',
  },
  {
    id: 'lounge',
    label: 'Jazz Lounge',
    short: 'Lounge',
    sub: 'Warm wood & string bulbs',
    defaultTheme: 'jazz',
  },
  {
    id: 'boiler360',
    label: '360° Boiler Room',
    short: '360° Boiler',
    sub: 'Crowd all around you',
    defaultTheme: 'underground',
  },
  {
    id: 'auditorium',
    label: 'Theater Auditorium',
    short: 'Auditorium',
    sub: 'Dark seated hall with spotlight on performer',
    defaultTheme: 'jazz',
  },
];

export type CrowdDifficulty = 'festival' | 'standard' | 'tough';

export type StageFxType = 'cryo' | 'confetti' | 'strobe' | 'cheer' | 'fire';

export interface PitchInfo {
  note: string;        // e.g. "A4" or "--"
  cents: number;       // -50 .. +50
  freq: number;        // Hz (0 if unclear)
  clarity: number;     // 0 .. 1
  keyEstimate: string; // e.g. "A Minor"
}

export interface GigSample {
  timeSec: number;
  hype: number;
  energy: number;
  bpm: number;
}

export interface GigReport {
  durationSec: number;
  peakHype: number;
  avgHype: number;
  avgBpm: number;
  dropsCount: number;
  topKey: string;
  audioUrl: string;
  hasVideo: boolean;
  isReels?: boolean;
  mimeType: string;
  samples: GigSample[];
}

export type DeckId = 'A' | 'B';

export type DemoTrackId = 'neon-pulse' | 'midnight-bass' | 'acid-warehouse' | 'sunset-arp';

export interface DeckState {
  id: DeckId;
  trackName: string;
  playing: boolean;
  scratching: boolean;
  vinylAngle: number; // radians, driven by playback + scratch
  duration: number;
  position: number;
  cuePoint: number;
  rate: number;      // 0.85 .. 1.15
  volume: number;    // 0 .. 1
  eqLow: number;     // -1 .. 1 (0 = unity, -1 = kill, +1 = boost)
  eqMid: number;     // -1 .. 1
  eqHigh: number;    // -1 .. 1
  filter: number;    // -1 (LPF) .. 0 (flat) .. +1 (HPF)
  peaks: number[];   // 48 normalized waveform bars
}

export interface MixerSnapshot {
  deckA: DeckState;
  deckB: DeckState;
  crossfader: number; // -1 (A) .. 0 (center) .. +1 (B)
}

export type MidiControlTarget =
  | 'deckA.play'
  | 'deckA.cue'
  | 'deckA.volume'
  | 'deckA.eqLow'
  | 'deckA.eqMid'
  | 'deckA.eqHigh'
  | 'deckA.filter'
  | 'deckA.rate'
  | 'deckA.jogTouch'
  | 'deckA.jogWheel'
  | 'deckB.play'
  | 'deckB.cue'
  | 'deckB.volume'
  | 'deckB.eqLow'
  | 'deckB.eqMid'
  | 'deckB.eqHigh'
  | 'deckB.filter'
  | 'deckB.rate'
  | 'deckB.jogTouch'
  | 'deckB.jogWheel'
  | 'mixer.crossfader'
  | 'fx.riser'
  | 'fx.roll'
  | 'fx.horn'
  | 'fx.brake';

export interface MidiBinding {
  target: MidiControlTarget;
  kind: 'note' | 'cc';
  channel: number; // 1..16
  number: number;  // 0..127
  relative?: boolean;
  invert?: boolean;
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface MidiStatus {
  supported: boolean;
  connected: boolean;
  devices: MidiDeviceInfo[];
  learningTarget: MidiControlTarget | null;
  lastSignal: string | null;
  error: string | null;
}

export type CrowdVibe = 'waiting' | 'swaying' | 'grooving' | 'hyped' | 'drop';

export type MusicMood = 'silent' | 'soothing' | 'groove' | 'buildup' | 'drop' | 'rock';

export type MusicGenre = 'ambient' | 'acoustic' | 'edm' | 'rock' | 'hiphop';

export interface AudioFrame {
  bass: number;        // 0..1 (20 - 140 Hz)
  lowMid: number;      // 0..1 (140 - 400 Hz)
  mid: number;         // 0..1 (400 - 2400 Hz)
  high: number;        // 0..1 (2400 - 12000 Hz)
  energy: number;      // 0..1 overall weighted musical energy
  rms: number;         // 0..1 input loudness
  isBeat: boolean;     // true on onset frame
  beatImpulse: number; // 0..1 decaying pulse per beat
  beatCount: number;   // 1..4 quarter-note bar counter
  isDrop: boolean;     // true on drop trigger frame
  dropPulse: number;   // 0..1 decaying drop euphoria
  laughPulse?: number; // 0..1 decaying audience laughter wave (Stand-Up)
  bpm: number;         // estimated or locked BPM
  beatPhase: number;   // continuous phase (radians, advances at BPM)
  hype: number;        // 0..100 crowd hype meter
  vibe: CrowdVibe;
  mood: MusicMood;     // detected musical character (soothing, buildup, drop, rock, etc.)
  genre: MusicGenre;   // inferred genre/texture
  buildupIntensity: number; // 0..1 escalating anticipation before drop
  melodyLift: number;  // 0..1 melodic pitch/mid lift for expressive hand waves
  bars: number[];      // 24 normalized spectrum bars for UI & LED wall
  pitch: PitchInfo;
  active: boolean;     // audio engine running
}

export interface CrowdReaction {
  id: number;
  text: string;
  tone: 'chill' | 'hype' | 'drop';
}

export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

export interface PerformerPose {
  active: boolean;
  detected: boolean;
  torsoX: number;         // -1..1 (positive = avatar's left / +X)
  torsoY: number;         // -1..1 vertical bounce/crouch
  torsoLean: number;      // -1..1 sideways tilt
  headYaw: number;        // -1..1 left/right look
  headPitch: number;      // -1..1 up/down nod
  leftArmRaise: number;   // -0.2..1.4 (0 = waist/decks, 1 = shoulder/up)
  leftArmSpread: number;  // -0.6..1.2 outward spread
  rightArmRaise: number;  // -0.2..1.4
  rightArmSpread: number; // -0.6..1.2
  handsUp: boolean;       // both arms raised high
  movementEnergy: number; // 0..1 motion intensity
}

export const STAGE_SETUPS: Array<{
  id: StageSetupId;
  label: string;
  short: string;
  description: string;
  defaultTheme: LightThemeId;
}> = [
  {
    id: 'dj',
    label: 'DJ Booth & Club',
    short: 'DJ Booth',
    description: 'Twin decks, live VU mixer, club lasers & dancefloor',
    defaultTheme: 'neon',
  },
  {
    id: 'vocal',
    label: 'Vocalist Stage',
    short: 'Singer',
    description: 'Chrome condenser mic, stage wedges & spotlight halo',
    defaultTheme: 'sunset',
  },
  {
    id: 'guitar',
    label: 'Guitar & Live Band',
    short: 'Guitar / Band',
    description: 'Tube amp stack, glowing pedalboard & rock truss rig',
    defaultTheme: 'underground',
  },
  {
    id: 'piano',
    label: 'Piano & Lounge',
    short: 'Piano',
    description: 'Stage grand keys, warm lamps & intimate jazz crowd',
    defaultTheme: 'jazz',
  },
  {
    id: 'standup',
    label: 'Stand-Up & Poetry',
    short: 'Stand-Up',
    description: 'Brick comedy backdrop, barstool, upright mic & stage spotlight',
    defaultTheme: 'jazz',
  },
];

export const LIGHT_THEMES: Record<
  LightThemeId,
  {
    label: string;
    primary: string;
    secondary: string;
    accent: string;
    fog: string;
    ambient: string;
  }
> = {
  neon: {
    label: 'Neon Club',
    primary: '#00f0ff',
    secondary: '#ff2e93',
    accent: '#8b5cf6',
    fog: '#070814',
    ambient: '#1a1635',
  },
  sunset: {
    label: 'Sunset Festival',
    primary: '#ff6b35',
    secondary: '#ff2a85',
    accent: '#ffd166',
    fog: '#120812',
    ambient: '#2a1424',
  },
  underground: {
    label: 'Underground Red',
    primary: '#ff2244',
    secondary: '#ff8800',
    accent: '#ffffff',
    fog: '#090406',
    ambient: '#220b10',
  },
  jazz: {
    label: 'Warm Lounge',
    primary: '#f59e0b',
    secondary: '#38bdf8',
    accent: '#fde68a',
    fog: '#0b0907',
    ambient: '#241c14',
  },
};

export type RoomRole = 'host' | 'fan';

export type RoomSignalStatus = 'offline' | 'connecting' | 'live';

export type RoomEmoteType = '🔥' | '🙌' | '⚡' | '🎉' | '❤️' | '😂' | '👏' | '🥳';

export type FanReactionType = 'cheer' | 'laugh' | 'clap' | 'whistle';

export interface RoomShowDetails {
  title: string;
  genre: string;
  welcomeNote: string;
}

export interface RoomJoinDetails {
  vibeTag?: string;
  color?: string;
  initialBanner?: string | null;
}

export interface RoomPeer {
  id: string;
  name: string;
  role: RoomRole;
  lastSeenMs: number;
  transport: 'local' | 'ws' | 'webrtc';
  color: string;
  bannerText?: string | null;
  vibeTag?: string | null;
}

export interface RoomState {
  connected: boolean;
  roomCode: string | null;
  selfId: string;
  selfName: string;
  selfRole: RoomRole;
  selfBanner: string | null;
  selfVibeTag?: string | null;
  showDetails?: RoomShowDetails | null;
  peers: RoomPeer[];
  p2pConnectedCount: number;
  signalStatus: RoomSignalStatus;
  audioStreamActive: boolean;
}

export type DeckSyncCommand =
  | { type: 'play'; deckId: DeckId }
  | { type: 'cue'; deckId: DeckId }
  | { type: 'seek'; deckId: DeckId; seconds: number }
  | { type: 'rate'; deckId: DeckId; rate: number }
  | { type: 'volume'; deckId: DeckId; volume: number }
  | { type: 'eq'; deckId: DeckId; band: 'low' | 'mid' | 'high'; value: number }
  | { type: 'filter'; deckId: DeckId; value: number }
  | { type: 'crossfader'; value: number }
  | { type: 'loadDemo'; deckId: DeckId; trackId: DemoTrackId }
  | { type: 'djFx'; fx: 'riser' | 'roll' | 'horn' | 'brake' }
  | { type: 'scratchBegin'; deckId: DeckId }
  | { type: 'scratchMove'; deckId: DeckId; delta: number }
  | { type: 'scratchEnd'; deckId: DeckId };
