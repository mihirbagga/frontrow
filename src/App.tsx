import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Disc3, Drama, Flag, Guitar, Hand, Megaphone, MessageSquare, Mic, Mic2, Piano, Play, Radio, Smile, Sparkles, Usb, Volume2, VolumeX } from 'lucide-react';
import { AudioEngine, createEmptyAudioFrame } from './audio/AudioEngine';
import { SessionRecorder } from './audio/SessionRecorder';
import { StandupLaughDetector, type LaughTier } from './audio/StandupLaughDetector';
import { BlingLayer } from './components/BlingLayer';
import { AuthGateModal } from './components/AuthGateModal';
import { loadActiveUser, saveActiveUser, type FrontRowUser } from './auth/userStore';
import { ControlDock } from './components/ControlDock';
import { CrowdFeed } from './components/CrowdFeed';
import { FanChatFeed, type FanChatMessage } from './components/FanChatFeed';
import { TeleprompterOverlay } from './components/TeleprompterOverlay';
import { TopBar } from './components/TopBar';
import { WebcamPip } from './components/WebcamPip';
import { MidiController } from './midi/MidiController';
import { createEmptyPose, PoseTracker } from './motion/PoseTracker';
import { LiveRoomManager } from './multiplayer/LiveRoomManager';
import { applyUiTheme, loadUiTheme, nextUiTheme, saveUiTheme, type UiThemeId } from './theme/uiThemes';

// 3D WebGL stage + Three.js (~535 kB) and closed panels are code-split and loaded lazily
const WiberStageCanvas = lazy(() =>
  import('./scene/WiberStageCanvas').then((m) => ({ default: m.WiberStageCanvas })),
);
const ArtistStudioPanel = lazy(() =>
  import('./components/ArtistStudioPanel').then((m) => ({ default: m.ArtistStudioPanel })),
);
const DjDeckConsole = lazy(() =>
  import('./components/DjDeckConsole').then((m) => ({ default: m.DjDeckConsole })),
);
const GigReportModal = lazy(() =>
  import('./components/GigReportModal').then((m) => ({ default: m.GigReportModal })),
);
const LiveRoomModal = lazy(() =>
  import('./components/LiveRoomModal').then((m) => ({ default: m.LiveRoomModal })),
);
const MidiMapperPanel = lazy(() =>
  import('./components/MidiMapperPanel').then((m) => ({ default: m.MidiMapperPanel })),
);

/** Becomes true the first time `flag` is true and stays true (keeps panel state after closing). */
function useOnceTrue(flag: boolean): boolean {
  const [seen, setSeen] = useState(flag);
  if (flag && !seen) setSeen(true);
  return seen || flag;
}
import {
  LIGHT_THEMES,
  STAGE_SETUPS,
  VENUE_SCENARIOS,
  type AudioFrame,
  type AudioInputDevice,
  type AudioSourceMode,
  type CameraPresetId,
  type CrowdDifficulty,
  type CrowdReaction,
  type CrowdVibe,
  type DeckId,
  type DeckSyncCommand,
  type DemoTrackId,
  type FanReactionType,
  type GigReport,
  type GrooveStyle,
  type LightThemeId,
  type MidiBinding,
  type MidiStatus,
  type MixerSnapshot,
  type MusicMood,
  type PerformerPose,
  type RoomEmoteType,
  type RoomShowDetails,
  type RoomState,
  type StageFxType,
  type StageSetupId,
  type VenueId,
} from './types/wiber';

const DROP_MESSAGES = [
  'MASSIVE DROP! Hands in the air!',
  'The whole floor just exploded!',
  'Front row is losing it!',
  'Insane energy on stage!',
];

const HYPED_MESSAGES = [
  'Crowd is locked in with your groove!',
  'Glowsticks going crazy right now!',
  'Everybody is bouncing to the beat!',
  'Pure live venue energy!',
];

const CHILL_MESSAGES = [
  'Audience swaying in the spotlight...',
  'Crowd warming up to your sound',
  'Smooth pocket — keep building!',
];

export function App() {
  const audioEngine = useMemo(() => new AudioEngine(), []);
  const poseTracker = useMemo(() => new PoseTracker(), []);
  const recorder = useMemo(() => new SessionRecorder(), []);
  const laughDetector = useMemo(() => new StandupLaughDetector(), []);

  const [setup, setSetup] = useState<StageSetupId>('dj');
  const [autoLaugh, setAutoLaugh] = useState(true);
  const [venue, setVenue] = useState<VenueId>('club');
  const [difficulty, setDifficulty] = useState<CrowdDifficulty>('standard');
  const [lighterMode, setLighterMode] = useState(false);
  const [visualsMode, setVisualsMode] = useState<'visuals' | 'logo'>('visuals');
  const [artistName, setArtistName] = useState('FRONTROW LIVE');
  const [stageLogo, setStageLogo] = useState<string | null>(() => {
    try {
      return localStorage.getItem('wiber_stage_logo_v1');
    } catch {
      return null;
    }
  });
  const [facePhoto, setFacePhoto] = useState<string | null>(() => {
    try {
      return localStorage.getItem('wiber_avatar_face_v1');
    } catch {
      return null;
    }
  });
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1'
      ? 'drone'
      : 'performer',
  );
  const [lightTheme, setLightTheme] = useState<LightThemeId>('neon');
  const [crowdCount, setCrowdCount] = useState(190);
  const [visibleCrowd, setVisibleCrowd] = useState(85);
  const [dynamicGrowth, setDynamicGrowth] = useState(true);

  const [studioOpen, setStudioOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<FanChatMessage[]>([]);
  const [fxEvent, setFxEvent] = useState<{ type: StageFxType; seq: number } | null>(null);

  const [prompterOpen, setPrompterOpen] = useState(false);
  const [prompterText, setPrompterText] = useState(`[VERSE 1]\nC                   G\nCity lights fading in the rearview\nAm                  F\nEvery chord echoes what we came through\n\n[CHORUS]\nC         G        Am        F\nHands up high, we own tonight!`);
  const [prompterSpeed, setPrompterSpeed] = useState(14);

  const [recording, setRecording] = useState(false);
  const [reelsMode, setReelsMode] = useState(false);
  const [gigReport, setGigReport] = useState<GigReport | null>(null);

  const [sourceMode, setSourceMode] = useState<AudioSourceMode>('groove');
  const [isActive, setIsActive] = useState(false);
  const [currentUser, setCurrentUser] = useState<FrontRowUser | null>(() => loadActiveUser());
  const [demoGuestMode, setDemoGuestMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return sp.get('demo') === '1' && !sp.get('room');
  });
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return new URLSearchParams(window.location.search).get('demo') !== '1';
  });
  const [zenMode, setZenMode] = useState(false);
  const [uiTheme, setUiTheme] = useState<UiThemeId>(() => loadUiTheme());
  useEffect(() => {
    applyUiTheme(uiTheme);
    saveUiTheme(uiTheme);
  }, [uiTheme]);

  const [devices, setDevices] = useState<AudioInputDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [micMonitoring, setMicMonitoring] = useState(false);

  const [grooveStyle, setGrooveStyle] = useState<GrooveStyle>('house');
  const [grooveBpm, setGrooveBpm] = useState(124);

  const [mixerOpen, setMixerOpen] = useState(false);
  const [mixerSnapshot, setMixerSnapshot] = useState<MixerSnapshot | null>(null);

  const [inputGain, setInputGain] = useState(1.4);
  const [crowdVolume, setCrowdVolume] = useState(0.25);

  const [frame, setFrame] = useState<AudioFrame>(() => createEmptyAudioFrame());
  const [pose, setPose] = useState<PerformerPose>(() => createEmptyPose());
  const [poseLoading, setPoseLoading] = useState(false);
  const [poseError, setPoseError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<CrowdReaction[]>([]);

  const [midiModalOpen, setMidiModalOpen] = useState(false);
  const [midiStatus, setMidiStatus] = useState<MidiStatus>(() => ({
    supported: typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function',
    connected: false,
    devices: [],
    learningTarget: null,
    lastSignal: null,
    error: null,
  }));
  const [midiBindings, setMidiBindings] = useState<MidiBinding[]>([]);
  const [externalSync, setExternalSync] = useState(false);
  const externalSyncRef = useRef(false);
  const decksReadyPromiseRef = useRef<Promise<void> | null>(null);

  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomState, setRoomState] = useState<RoomState>({
    connected: false,
    roomCode: null,
    selfId: '',
    selfName: 'Live Artist',
    selfRole: 'host',
    selfBanner: null,
    peers: [],
    p2pConnectedCount: 0,
    signalStatus: 'offline',
    audioStreamActive: false,
  });
  const [remoteAudioStream, setRemoteAudioStream] = useState<MediaStream | null>(null);
  const [remoteAudioMuted, setRemoteAudioMuted] = useState(false);
  const [audioUnlockNeeded, setAudioUnlockNeeded] = useState(false);
  const remoteAudioElRef = useRef<HTMLAudioElement | null>(null);
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;
  const [roomEmote, setRoomEmote] = useState<{
    senderId: string;
    emote: RoomEmoteType;
    seq: number;
  } | null>(null);
  const [roomCheer, setRoomCheer] = useState<{
    senderId: string;
    action: FanReactionType;
    seq: number;
  } | null>(null);
  const [bannerOpen, setBannerOpen] = useState(false);
  const [bannerDraft, setBannerDraft] = useState('DROP IT!');
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const code = new URLSearchParams(window.location.search).get('room');
    return code ? code.trim().toUpperCase() : null;
  });
  const [roomShowDetails, setRoomShowDetails] = useState<RoomShowDetails | null>(null);
  const [fanJoinName, setFanJoinName] = useState<string>(() => {
    try {
      return localStorage.getItem('wiber_fan_name_v1') || loadActiveUser()?.username || '';
    } catch {
      return '';
    }
  });
  const [fanJoinVibe, setFanJoinVibe] = useState('Front Row Hype');
  const [fanJoinColor, setFanJoinColor] = useState('#00f0ff');
  const [fanJoinBanner, setFanJoinBanner] = useState('');
  const [showEndedBanner, setShowEndedBanner] = useState(false);
  const wasConnectedAsFanRef = useRef(false);
  const lastAudioBroadcastRef = useRef(0);
  const isApplyingRemoteRef = useRef(false);

  const lastVibeRef = useRef<CrowdVibe>('waiting');
  const lastMoodRef = useRef<MusicMood>('silent');
  const lastReactionAtRef = useRef(0);
  const lastHandsUpBoostRef = useRef(0);
  const handsUpHoldStartRef = useRef<number | null>(null);
  const reactionIdRef = useRef(1);
  const chatIdRef = useRef(1);
  const fxSeqRef = useRef(1);
  const lastLaughTickRef = useRef(performance.now());
  const setupRef = useRef(setup);
  setupRef.current = setup;
  const sourceModeRef = useRef(sourceMode);
  sourceModeRef.current = sourceMode;
  const autoLaughRef = useRef(autoLaugh);
  autoLaughRef.current = autoLaugh;

  const pushReaction = useCallback((text: string, tone: CrowdReaction['tone']) => {
    const id = reactionIdRef.current++;
    setReactions((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 4500);
  }, []);

  const triggerStageFx = useCallback(
    (type: StageFxType, fromRemote = false) => {
      const seq = fxSeqRef.current++;
      setFxEvent({ type, seq });
      if (type === 'cheer') {
        audioEngine.triggerCheerBurst(1.2);
        pushReaction('Crowd erupts in cheers!', 'drop');
      } else if (type === 'cryo') {
        audioEngine.boostHype(6);
      } else if (type === 'confetti') {
        audioEngine.boostHype(10);
        audioEngine.triggerCheerBurst(1.0);
      }
      if (!fromRemote) {
        roomManagerRef.current?.sendStageFx(type);
      }
    },
    [audioEngine, pushReaction],
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (k === 'h') setZenMode((v) => !v);
      if (k === 't') setUiTheme((v) => nextUiTheme(v));
      if (k === '1') triggerStageFx('cryo');
      if (k === '2') triggerStageFx('confetti');
      if (k === '3') triggerStageFx('strobe');
      if (k === '4') triggerStageFx('cheer');
      if (k === '5') triggerStageFx('fire');
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      audioEngine.dispose();
      poseTracker.dispose();
      recorder.dispose();
    };
  }, [audioEngine, poseTracker, recorder, triggerStageFx]);

  const refreshDevices = useCallback(async () => {
    try {
      const list = await audioEngine.listAudioInputs();
      setDevices(list);
    } catch {
      // ignore
    }
  }, [audioEngine]);

  const handleSelectSetup = (nextSetup: StageSetupId) => {
    setSetup(nextSetup);
    audioEngine.setStageSetup(nextSetup);
    laughDetector.reset();
    if (nextSetup !== 'dj') {
      setMixerOpen(false);
    }
    if (nextSetup === 'standup') {
      setVenue('auditorium');
    }
    const meta = STAGE_SETUPS.find((s) => s.id === nextSetup);
    if (meta) {
      setLightTheme(meta.defaultTheme);
    }
  };

  const handleChangeStageLogo = (dataUrl: string | null) => {
    setStageLogo(dataUrl);
    try {
      if (dataUrl) localStorage.setItem('wiber_stage_logo_v1', dataUrl);
      else localStorage.removeItem('wiber_stage_logo_v1');
    } catch {
      // ignore quota errors
    }
    if (dataUrl) {
      setVisualsMode('logo');
      pushReaction('Stage logo updated on LED backdrop & booth banner!', 'hype');
    }
  };

  const handleChangeFacePhoto = (dataUrl: string | null) => {
    setFacePhoto(dataUrl);
    try {
      if (dataUrl) localStorage.setItem('wiber_avatar_face_v1', dataUrl);
      else localStorage.removeItem('wiber_avatar_face_v1');
    } catch {
      // ignore quota errors
    }
    if (dataUrl) {
      pushReaction('Avatar face updated! View in Crowd Cam or Side Stage.', 'hype');
    }
  };

  const handleSelectVenue = (nextVenue: VenueId) => {
    setVenue(nextVenue);
    const meta = VENUE_SCENARIOS.find((v) => v.id === nextVenue);
    if (meta) {
      setLightTheme(meta.defaultTheme);
    }
  };

  const syncBroadcastStream = useCallback(() => {
    if (roomStateRef.current.selfRole !== 'host') return;
    void audioEngine.getBroadcastStream().then((stream) => {
      roomManagerRef.current?.setLocalAudioStream(stream);
    });
  }, [audioEngine]);

  const handleStartMic = async (deviceOverride?: string) => {
    setMicError(null);
    try {
      await audioEngine.startMic(deviceOverride ?? (selectedDeviceId || undefined));
      setSourceMode('mic');
      setIsActive(true);
      setShowOnboarding(false);
      syncBroadcastStream();
      await refreshDevices();
      const micMsg =
        setup === 'vocal'
          ? 'Mic Live for Singing — sing into your mic & watch the crowd react!'
          : setup === 'guitar'
            ? 'Mic Live for Guitar — strum or plug in & pack the room!'
            : 'Live audio connected — play or sing!';
      pushReaction(micMsg, 'chill');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone access denied. Check browser permissions or Watch Demo.';
      setMicError(msg);
      setIsActive(false);
    }
  };

  const handleStartGroove = async (style?: GrooveStyle) => {
    setMicError(null);
    const targetStyle = style ?? grooveStyle;
    await audioEngine.startGroove(targetStyle);
    if (style === 'house') setGrooveBpm(124);
    if (style === 'techno') setGrooveBpm(132);
    if (style === 'hiphop') setGrooveBpm(94);
    if (style === 'lofi') setGrooveBpm(84);
    setSourceMode('groove');
    setIsActive(true);
    setShowOnboarding(false);
    syncBroadcastStream();
  };

  const handleWatchDemo = async () => {
    const demoStyle: GrooveStyle =
      setup === 'vocal' || setup === 'piano'
        ? 'lofi'
        : setup === 'standup'
          ? 'hiphop'
          : 'house';
    setGrooveStyle(demoStyle);
    await handleStartGroove(demoStyle);
    setCameraPreset('drone');
    audioEngine.boostHype(28);
    if (setup === 'standup') {
      audioEngine.triggerLaughBurst('laugh', 1.0);
    } else {
      audioEngine.triggerCheerBurst(1.0);
    }
    pushReaction('Watching Live Stage Demo — explore cameras, FX & crowd energy!', 'hype');
  };

  const handleStartDecks = async () => {
    setMicError(null);
    externalSyncRef.current = false;
    setExternalSync(false);
    audioEngine.setExternalMidiMirror(false);
    setSourceMode('decks');
    setMixerOpen(true);
    setShowOnboarding(false);
    const snap = await audioEngine.startDecks(true);
    if (snap) setMixerSnapshot(snap);
    setIsActive(true);
    syncBroadcastStream();
    pushReaction('Built-In Dual-Deck DJ Mixer live! Drop Deck B & slide the crossfader.', 'hype');
  };

  const handleStartRekordbox = async () => {
    setMicError(null);
    externalSyncRef.current = true;
    setExternalSync(true);
    audioEngine.setExternalMidiMirror(true);
    await audioEngine.ensureMixerForExternalSync();
    syncMixerSnapshot();
    setMixerOpen(false);
    try {
      await audioEngine.startMic(selectedDeviceId || undefined);
      setSourceMode('mic');
      setIsActive(true);
      syncBroadcastStream();
      await refreshDevices();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Audio interface permission needed so Rekordbox audio drives the crowd.';
      setMicError(msg);
    }
    setShowOnboarding(false);
    if (!midiStatus.connected) {
      setMidiModalOpen(true);
    }
    pushReaction('Rekordbox / External DJ Sync ON — connect USB MIDI & pick your Rekordbox audio input!', 'hype');
  };

  const syncMixerSnapshot = useCallback(() => {
    const snap = audioEngine.getMixerSnapshot();
    if (snap) setMixerSnapshot(snap);
  }, [audioEngine]);

  const roomManagerRef = useRef<LiveRoomManager | null>(null);

  const applyDeckCommand = useCallback(
    (cmd: DeckSyncCommand, broadcast: boolean) => {
      switch (cmd.type) {
        case 'play':
          audioEngine.toggleDeckPlay(cmd.deckId);
          setIsActive(audioEngine.isActive() || externalSyncRef.current);
          break;
        case 'cue':
          audioEngine.cueDeck(cmd.deckId);
          setIsActive(audioEngine.isActive() || externalSyncRef.current);
          break;
        case 'seek':
          audioEngine.seekDeck(cmd.deckId, cmd.seconds);
          break;
        case 'rate':
          audioEngine.setDeckRate(cmd.deckId, cmd.rate);
          break;
        case 'volume':
          audioEngine.setDeckVolume(cmd.deckId, cmd.volume);
          break;
        case 'eq':
          audioEngine.setDeckEq(cmd.deckId, cmd.band, cmd.value);
          break;
        case 'filter':
          audioEngine.setDeckFilter(cmd.deckId, cmd.value);
          break;
        case 'crossfader':
          audioEngine.setCrossfader(cmd.value);
          break;
        case 'loadDemo':
          void audioEngine.loadDeckDemo(cmd.deckId, cmd.trackId).then(syncMixerSnapshot);
          break;
        case 'djFx':
          audioEngine.triggerDjFx(cmd.fx);
          if (cmd.fx === 'horn') pushReaction('AIRHORN! Crowd goes wild!', 'drop');
          break;
        case 'scratchBegin':
          audioEngine.beginDeckScratch(cmd.deckId);
          break;
        case 'scratchMove':
          audioEngine.moveDeckScratch(cmd.deckId, cmd.delta);
          break;
        case 'scratchEnd':
          audioEngine.endDeckScratch(cmd.deckId);
          break;
      }
      syncMixerSnapshot();
      if (broadcast) {
        roomManagerRef.current?.sendDeckCommand(cmd);
      }
    },
    [audioEngine, pushReaction, syncMixerSnapshot],
  );

  const ensureDecksReadyFromMidi = useCallback(async () => {
    if (audioEngine.getMode() === 'mic' || externalSyncRef.current) {
      // Preserve live external audio (e.g. Rekordbox routed via Mic/Loopback) while mirroring MIDI onto 3D decks
      audioEngine.setExternalMidiMirror(true);
      if (!externalSyncRef.current) {
        externalSyncRef.current = true;
        setExternalSync(true);
      }
      if (!audioEngine.getMixerSnapshot()) {
        if (!decksReadyPromiseRef.current) {
          decksReadyPromiseRef.current = audioEngine
            .ensureMixerForExternalSync()
            .then(() => undefined)
            .finally(() => {
              decksReadyPromiseRef.current = null;
            });
        }
        await decksReadyPromiseRef.current;
      }
      syncMixerSnapshot();
      return;
    }

    if (audioEngine.getMode() !== 'decks') {
      if (!decksReadyPromiseRef.current) {
        decksReadyPromiseRef.current = (async () => {
          setSourceMode('decks');
          setMixerOpen(true);
          setShowOnboarding(false);
          await audioEngine.startDecks(false);
          syncMixerSnapshot();
        })().finally(() => {
          decksReadyPromiseRef.current = null;
        });
      }
      await decksReadyPromiseRef.current;
    }
  }, [audioEngine, syncMixerSnapshot]);

  const midiController = useMemo(
    () =>
      new MidiController({
        onPlay: (deck) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: 'play', deckId: deck }, true);
          });
        },
        onCue: (deck) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: 'cue', deckId: deck }, true);
          });
        },
        onVolume: (deck, val) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: 'volume', deckId: deck, volume: val }, true);
          });
        },
        onEq: (deck, band, val) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: 'eq', deckId: deck, band, value: val }, true);
          });
        },
        onFilter: (deck, val) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: 'filter', deckId: deck, value: val }, true);
          });
        },
        onRate: (deck, rate) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: 'rate', deckId: deck, rate }, true);
          });
        },
        onJogTouch: (deck, pressed) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: pressed ? 'scratchBegin' : 'scratchEnd', deckId: deck }, true);
          });
        },
        onJogWheel: (deck, delta, touching) => {
          void ensureDecksReadyFromMidi().then(() => {
            const snap = audioEngine.getMixerSnapshot();
            const d = deck === 'A' ? snap?.deckA : snap?.deckB;
            if (touching || !d?.playing) {
              if (!d?.scratching) applyDeckCommand({ type: 'scratchBegin', deckId: deck }, true);
              applyDeckCommand({ type: 'scratchMove', deckId: deck, delta: delta * 0.042 }, true);
            } else if (d) {
              applyDeckCommand({ type: 'seek', deckId: deck, seconds: d.position + delta * 0.008 }, true);
            }
          });
        },
        onCrossfader: (val) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: 'crossfader', value: val }, true);
          });
        },
        onTriggerFx: (fx) => {
          void ensureDecksReadyFromMidi().then(() => {
            applyDeckCommand({ type: 'djFx', fx }, true);
          });
        },
      }),
    [applyDeckCommand, audioEngine, ensureDecksReadyFromMidi],
  );

  const stageSyncRef = useRef({ venue, setup, lightTheme, artistName, visualsMode, stageLogo, showDetails: roomShowDetails });
  stageSyncRef.current = { venue, setup, lightTheme, artistName, visualsMode, stageLogo, showDetails: roomShowDetails };

  const playFanReactionEffects = useCallback(
    (action: FanReactionType, senderName: string) => {
      if (action === 'laugh') {
        laughDetector.notifyCrowdAudioStarted(1900);
        audioEngine.triggerLaughBurst('laugh', 0.92);
        pushReaction(`@${senderName} laughed! 😂`, 'hype');
      } else if (action === 'clap') {
        laughDetector.notifyCrowdAudioStarted(1700);
        audioEngine.triggerClapBurst(1.0);
        pushReaction(`@${senderName} clapped! 👏`, 'hype');
      } else if (action === 'whistle') {
        laughDetector.notifyCrowdAudioStarted(1300);
        audioEngine.triggerWhistleBurst(1.0);
        pushReaction(`@${senderName} whistled! 📣`, 'drop');
      } else {
        audioEngine.boostHype(6);
        audioEngine.triggerCheerBurst(0.9);
        pushReaction(`@${senderName} cheered!`, 'hype');
      }
    },
    [audioEngine, laughDetector, pushReaction],
  );

  useEffect(() => {
    let lastPeerCount = 0;
    const announcedFans = new Set<string>();
    const manager = new LiveRoomManager({
      onStateChange: (next) => {
        setRoomState(next);
        if (!next.connected || next.selfRole === 'host') {
          audioEngine.setRemoteAudioFrame(null);
        }
        if (next.selfRole === 'host' && next.peers.length > lastPeerCount) {
          manager.sendStageState(stageSyncRef.current);
        }
        next.peers.forEach((p) => {
          if (!announcedFans.has(p.id)) {
            announcedFans.add(p.id);
            if (p.role === 'fan') {
              if (next.selfRole === 'host') {
                pushReaction(`@${p.name} joined the crowd!`, 'hype');
              }
              const cid = chatIdRef.current++;
              setChatMessages((prev) => [
                ...prev.slice(-39),
                { id: cid, user: p.name, color: p.color, text: 'joined the crowd', system: true },
              ]);
            }
          }
        });
        if (!next.connected) {
          announcedFans.clear();
        }
        lastPeerCount = next.peers.length;
      },
      onStageState: (payload) => {
        isApplyingRemoteRef.current = true;
        setVenue(payload.venue);
        setSetup(payload.setup);
        audioEngine.setStageSetup(payload.setup);
        setLightTheme(payload.lightTheme);
        setArtistName(payload.artistName);
        setVisualsMode(payload.visualsMode);
        if (payload.stageLogo !== undefined) {
          setStageLogo(payload.stageLogo);
        }
        if (payload.showDetails !== undefined) {
          setRoomShowDetails(payload.showDetails);
        }
        queueMicrotask(() => {
          isApplyingRemoteRef.current = false;
        });
      },
      onAudioFrame: (rf) => {
        audioEngine.setRemoteAudioFrame(rf);
      },
      onRemoteAudioStream: (stream) => {
        setRemoteAudioStream(stream);
      },
      onDeckCommand: (cmd) => {
        void ensureDecksReadyFromMidi().then(() => {
          applyDeckCommand(cmd, false);
        });
      },
      onStageFx: (fx) => {
        triggerStageFx(fx, true);
      },
      onFanCheer: (senderId, name, action) => {
        setRoomCheer({ senderId, action, seq: fxSeqRef.current++ });
        playFanReactionEffects(action, name);
      },
      onEmote: (senderId, name, emote) => {
        const seq = fxSeqRef.current++;
        setRoomEmote({ senderId, emote, seq });
        audioEngine.boostHype(4);
        pushReaction(`${name} sent ${emote}`, 'hype');
      },
      onChat: (user, color, text) => {
        const id = chatIdRef.current++;
        setChatMessages((prev) => [...prev.slice(-39), { id, user, color, text }]);
      },
    });
    roomManagerRef.current = manager;

    // Prompt fan for their name before stepping into the crowd when opening ?room=FRONTROW-XXXX
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setPendingRoomCode(roomParam.trim().toUpperCase());
      setShowOnboarding(false);
      setCameraPreset('crowd');
    }

    return () => {
      manager.dispose();
      roomManagerRef.current = null;
    };
  }, [applyDeckCommand, audioEngine, ensureDecksReadyFromMidi, playFanReactionEffects, pushReaction, triggerStageFx]);

  useEffect(() => {
    if (!roomState.connected || roomState.selfRole === 'fan' || isApplyingRemoteRef.current) return;
    roomManagerRef.current?.sendStageState({
      venue,
      setup,
      lightTheme,
      artistName,
      visualsMode,
      stageLogo,
      showDetails: roomShowDetails,
    });
  }, [artistName, lightTheme, roomShowDetails, roomState.connected, roomState.selfRole, setup, stageLogo, venue, visualsMode]);

  useEffect(() => {
    if (!roomState.connected || roomState.selfRole !== 'host') return;
    syncBroadcastStream();

    // Keep AudioFrame & heartbeats flowing smoothly even when Host tab is in the background (rAF paused)
    let worker: Worker | null = null;
    let workerUrl: string | null = null;
    let fallbackTimer: number | null = null;
    let tickCount = 0;

    const onBgTick = () => {
      if (!document.hidden) return;
      const now = performance.now();
      if (now - lastAudioBroadcastRef.current >= 55) {
        lastAudioBroadcastRef.current = now;
        const bgFrame = audioEngine.sample();
        roomManagerRef.current?.sendAudioFrame(bgFrame);
      }
      tickCount++;
      if (tickCount % 30 === 0) {
        roomManagerRef.current?.pulseHeartbeat();
      }
    };

    try {
      const blob = new Blob(
        ['setInterval(() => postMessage(0), 65);'],
        { type: 'application/javascript' },
      );
      workerUrl = URL.createObjectURL(blob);
      worker = new Worker(workerUrl);
      worker.onmessage = onBgTick;
    } catch {
      fallbackTimer = window.setInterval(onBgTick, 250);
    }

    return () => {
      if (worker) worker.terminate();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      if (fallbackTimer !== null) clearInterval(fallbackTimer);
    };
  }, [audioEngine, roomState.connected, roomState.selfRole, syncBroadcastStream]);

  useEffect(() => {
    let lastDeviceCount = 0;
    midiController.subscribe(
      (nextStatus) => {
        setMidiStatus(nextStatus);
        if (nextStatus.devices.length > lastDeviceCount && nextStatus.devices[0]) {
          pushReaction(`MIDI Auto-Detected: ${nextStatus.devices[0].name} ready!`, 'hype');
        }
        lastDeviceCount = nextStatus.devices.length;
      },
      setMidiBindings,
    );
    void midiController.autoDetect();
    return () => {
      midiController.dispose();
    };
  }, [midiController, pushReaction]);

  const handleStopAudio = () => {
    audioEngine.stopAll();
    setIsActive(false);
    syncMixerSnapshot();
  };

  const handleSelectDevice = async (id: string) => {
    setSelectedDeviceId(id);
    if (sourceMode === 'mic' && isActive) {
      await handleStartMic(id || undefined);
    }
  };

  const handleTogglePose = async () => {
    setPoseError(null);
    if (poseTracker.isRunning()) {
      poseTracker.stop();
      setPose(createEmptyPose());
      return;
    }

    setPoseLoading(true);
    try {
      await poseTracker.start();
      setPose((prev) => ({ ...prev, active: true }));
      pushReaction('Motion mirroring ON — switch to Crowd Cam or raise both hands!', 'hype');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Webcam access denied or unavailable.';
      setPoseError(msg);
      poseTracker.stop();
      setPose(createEmptyPose());
    } finally {
      setPoseLoading(false);
    }
  };

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement | null) => {
    stageCanvasRef.current = canvas;
  }, []);

  const handleToggleReels = useCallback(() => {
    setReelsMode((prev) => {
      const next = !prev;
      pushReaction(
        next
          ? 'Reel View ON — hit Record to capture a vertical Reel!'
          : 'Full Widescreen Stage View restored.',
        'chill',
      );
      return next;
    });
  }, [pushReaction]);

  const handleToggleRecord = async () => {
    if (recording) {
      try {
        const report = await recorder.stop();
        setRecording(false);
        setGigReport(report);
      } catch {
        setRecording(false);
      }
      return;
    }

    const stream = await audioEngine.getRecordingStream();
    const canvas =
      stageCanvasRef.current ??
      (document.querySelector('.wiber-canvas-root canvas') as HTMLCanvasElement | null);
    if (!stream && !canvas) return;
    recorder.start(stream, canvas, { isReels: reelsMode });
    setRecording(true);
    pushReaction(
      canvas
        ? reelsMode
          ? 'Recording Vertical Reel (stage, crowd & live audio)...'
          : 'Recording 3D stage, crowd & live audio (any camera view)...'
        : 'Recording live gig & crowd hype timeline...',
      'hype',
    );
  };

  const triggerStandupLaugh = useCallback(
    (tier: Exclude<LaughTier, 'none'> = 'laugh', strength = 0.92, reason?: string) => {
      laughDetector.notifyCrowdAudioStarted(tier === 'roar' ? 2400 : 1850);
      audioEngine.triggerLaughBurst(tier, strength);
      const label =
        tier === 'roar'
          ? 'Big laugh & applause!'
          : tier === 'laugh'
            ? 'Auditorium bursts laughing!'
            : 'Audience chuckles';
      pushReaction(reason ? `${label} (${reason})` : label, tier === 'roar' ? 'drop' : tier === 'laugh' ? 'hype' : 'chill');
    },
    [audioEngine, laughDetector, pushReaction],
  );

  const isAudience = roomState.connected && roomState.selfRole === 'fan';
  // Fans opening an invite link only need a display name, no Backstage Pass / password
  const fanGuest = !currentUser && (Boolean(pendingRoomCode) || isAudience);
  const isAudienceRef = useRef(isAudience);

  // Show "show ended" banner when host disconnects while we are watching as a fan
  useEffect(() => {
    if (isAudience) {
      wasConnectedAsFanRef.current = true;
      setShowEndedBanner(false);
    } else if (wasConnectedAsFanRef.current && !isAudience && !pendingRoomCode) {
      // We were connected as fan but are no longer — host ended / disconnected
      wasConnectedAsFanRef.current = false;
      setShowEndedBanner(true);
    }
  }, [isAudience, pendingRoomCode]);
  isAudienceRef.current = isAudience;

  // Optional browser Web Speech cue listener for smarter stand-up punchline timing
  useEffect(() => {
    if (setup !== 'standup' || !autoLaugh || sourceMode !== 'mic' || !isActive || isAudience) {
      return;
    }
    type SpeechRecCtor = new () => {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;

    let stopped = false;
    let rec: InstanceType<SpeechRecCtor> | null = null;
    try {
      rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (ev) => {
        const last = ev.results[ev.results.length - 1];
        if (last && last[0]?.transcript) {
          laughDetector.pushTranscriptHint(last[0].transcript, last.isFinal);
        }
      };
      rec.onerror = () => {
        // fail silently if offline or speech service blocked
      };
      rec.onend = () => {
        if (!stopped && rec) {
          try {
            rec.start();
          } catch {
            // ignore restart error
          }
        }
      };
      rec.start();
    } catch {
      return;
    }

    return () => {
      stopped = true;
      try {
        rec?.stop();
      } catch {
        // ignore
      }
    };
  }, [autoLaugh, isActive, isAudience, laughDetector, setup, sourceMode]);

  const poseActiveRef = useRef(false);
  const visibleCrowdRef = useRef(visibleCrowd);
  const mixerOpenRef = useRef(mixerOpen);
  mixerOpenRef.current = mixerOpen;

  // Prefetch the 3D stage chunk quietly while the user is on the Auth Gate
  useEffect(() => {
    if (currentUser) return;
    const timer = window.setTimeout(() => {
      void import('./scene/WiberStageCanvas');
    }, 650);
    return () => window.clearTimeout(timer);
  }, [currentUser]);

  const handleToggleZen = useCallback(() => setZenMode((v) => !v), []);
  const handleToggleSettings = useCallback(() => setSettingsOpen((v) => !v), []);
  const handleCloseChat = useCallback(() => setChatOpen(false), []);
  const handleOpenRoom = useCallback(() => setRoomModalOpen(true), []);
  const handleStopPose = useCallback(() => {
    poseTracker.stop();
    poseActiveRef.current = false;
    setPose(createEmptyPose());
  }, [poseTracker]);
  const handleOpenAuth = useCallback(() => {
    setDemoGuestMode(false);
  }, []);
  const handleLogout = useCallback(() => {
    roomManagerRef.current?.leaveRoom();
    setRoomShowDetails(null);
    setChatMessages([]);
    saveActiveUser(null);
    setCurrentUser(null);
    setDemoGuestMode(false);
  }, []);

  const handleFrame = useCallback(
    (
      nextFrame: AudioFrame,
      nextPose: PerformerPose,
      nextMixer: MixerSnapshot | null,
      nextVisibleCrowd: number,
    ) => {
      setFrame(nextFrame);
      if (nextPose.active || poseActiveRef.current) {
        poseActiveRef.current = nextPose.active;
        setPose({ ...nextPose });
      }
      if (nextVisibleCrowd !== visibleCrowdRef.current) {
        visibleCrowdRef.current = nextVisibleCrowd;
        setVisibleCrowd(nextVisibleCrowd);
      }
      if (nextMixer && (mixerOpenRef.current || nextMixer.deckA.playing || nextMixer.deckB.playing)) {
        setMixerSnapshot(nextMixer);
      }
      recorder.pushFrame(nextFrame);
      const now = performance.now();

      // Stream Host audio frame pulse (~20fps) to connected Audience browsers
      if (
        roomStateRef.current.connected &&
        roomStateRef.current.selfRole === 'host' &&
        now - lastAudioBroadcastRef.current >= 50
      ) {
        lastAudioBroadcastRef.current = now;
        roomManagerRef.current?.sendAudioFrame(nextFrame);
      }

      // Stand-Up intelligent laugh detector (setup -> punchline prosody -> comedic pause)
      if (
        setupRef.current === 'standup' &&
        sourceModeRef.current === 'mic' &&
        autoLaughRef.current &&
        !isAudienceRef.current &&
        nextFrame.active
      ) {
        const dtSec = Math.min(0.08, (now - lastLaughTickRef.current) / 1000);
        lastLaughTickRef.current = now;
        const decision = laughDetector.update({
          rms: nextFrame.rms,
          mid: nextFrame.mid,
          high: nextFrame.high,
          pitchFreq: nextFrame.pitch.freq,
          pitchClarity: nextFrame.pitch.clarity,
          nowMs: now,
          dtSec,
        });
        if (decision.tier !== 'none') {
          triggerStandupLaugh(decision.tier, decision.strength, decision.reason);
        }
      } else {
        lastLaughTickRef.current = now;
      }

      // Hands-up gesture hype trigger (hold ~350ms, 6s cooldown)
      if (nextPose.active && nextPose.detected && nextPose.handsUp) {
        if (handsUpHoldStartRef.current === null) {
          handsUpHoldStartRef.current = now;
        } else if (
          now - handsUpHoldStartRef.current > 350 &&
          now - lastHandsUpBoostRef.current > 6000
        ) {
          lastHandsUpBoostRef.current = now;
          audioEngine.boostHype(14);
          audioEngine.triggerCheerBurst(1.15);
          pushReaction('Hands up! Crowd loves the stage energy!', 'drop');
          lastReactionAtRef.current = now;
        }
      } else {
        handsUpHoldStartRef.current = null;
      }

      if (nextFrame.isDrop && setupRef.current === 'dj') {
        const msg = DROP_MESSAGES[Math.floor(Math.random() * DROP_MESSAGES.length)];
        pushReaction(msg, 'drop');
        lastReactionAtRef.current = now;
      } else if (nextFrame.mood !== lastMoodRef.current && now - lastReactionAtRef.current > 3600) {
        if (nextFrame.mood === 'soothing') {
          pushReaction('Soothing melody — crowd lights up phone flashlights ✨', 'chill');
          lastReactionAtRef.current = now;
        } else if (nextFrame.mood === 'buildup') {
          pushReaction('Build-up tension rising — crowd anticipating the drop!', 'hype');
          lastReactionAtRef.current = now;
        } else if (nextFrame.mood === 'rock') {
          pushReaction('High-energy rock riff — front row headbanging!', 'hype');
          lastReactionAtRef.current = now;
        }
      } else if (
        nextFrame.vibe !== lastVibeRef.current &&
        now - lastReactionAtRef.current > 4200
      ) {
        if (nextFrame.vibe === 'hyped') {
          pushReaction(
            HYPED_MESSAGES[Math.floor(Math.random() * HYPED_MESSAGES.length)],
            'hype',
          );
          lastReactionAtRef.current = now;
        } else if (nextFrame.vibe === 'grooving' && lastVibeRef.current === 'swaying') {
          const baseMsg = CHILL_MESSAGES[Math.floor(Math.random() * CHILL_MESSAGES.length)];
          pushReaction(
            setupRef.current === 'standup' ? baseMsg : `${baseMsg} (${nextFrame.bpm} BPM)`,
            'chill',
          );
          lastReactionAtRef.current = now;
        }
      }
      lastVibeRef.current = nextFrame.vibe;
      lastMoodRef.current = nextFrame.mood;
    },
    [audioEngine, laughDetector, pushReaction, recorder, triggerStandupLaugh],
  );

  const studioMounted = useOnceTrue(studioOpen);
  const midiMounted = useOnceTrue(midiModalOpen);
  const roomMounted = useOnceTrue(roomModalOpen);
  const decksMounted = useOnceTrue(mixerOpen && sourceMode === 'decks');

  useEffect(() => {
    const el = remoteAudioElRef.current;
    if (!el) return;
    if (!isAudience || !remoteAudioStream) {
      el.srcObject = null;
      setAudioUnlockNeeded(false);
      return;
    }
    el.srcObject = remoteAudioStream;
    el.muted = remoteAudioMuted;
    void el
      .play()
      .then(() => {
        setAudioUnlockNeeded(false);
      })
      .catch(() => {
        setAudioUnlockNeeded(true);
      });
  }, [isAudience, remoteAudioMuted, remoteAudioStream]);

  const handleToggleRemoteAudio = useCallback(() => {
    const el = remoteAudioElRef.current;
    if (audioUnlockNeeded && el) {
      el.muted = false;
      setRemoteAudioMuted(false);
      void el
        .play()
        .then(() => setAudioUnlockNeeded(false))
        .catch(() => {});
      return;
    }
    setRemoteAudioMuted((m) => !m);
  }, [audioUnlockNeeded]);

  const handleSendRoomEmote = useCallback(
    (emote: RoomEmoteType) => {
      const seq = fxSeqRef.current++;
      setRoomEmote({
        senderId: roomState.selfId || 'self',
        emote,
        seq,
      });
      audioEngine.boostHype(4);
      roomManagerRef.current?.sendEmote(emote);
    },
    [audioEngine, roomState.selfId],
  );

  const handleSendFanCheer = useCallback(
    (action: FanReactionType = 'cheer') => {
      const seq = fxSeqRef.current++;
      setRoomCheer({
        senderId: roomState.selfId || 'self',
        action,
        seq,
      });
      playFanReactionEffects(action, roomState.selfName);
      roomManagerRef.current?.sendFanCheer(action);
    },
    [playFanReactionEffects, roomState.selfId, roomState.selfName],
  );

  const handleApplyBanner = useCallback(
    (text: string | null) => {
      const clean = text?.trim().slice(0, 28) || null;
      if (clean) setBannerDraft(clean);
      roomManagerRef.current?.sendBanner(clean);
      setBannerOpen(false);
    },
    [],
  );

  const handleSendChatText = useCallback(
    (text: string) => {
      const id = chatIdRef.current++;
      const displayName =
        roomState.selfRole === 'host'
          ? artistName.trim() || roomState.selfName
          : roomState.selfName || artistName;
      setChatMessages((prev) => [
        ...prev.slice(-39),
        { id, user: displayName, color: '#00f0ff', text },
      ]);
      roomManagerRef.current?.sendChat(text, displayName);
    },
    [artistName, roomState.selfName, roomState.selfRole],
  );

  return (
    <div
      className={`wiber-app vibe-${frame.vibe} ${frame.active ? 'is-live' : ''} ${frame.dropPulse > 0.35 ? 'is-drop' : ''}`}
    >
      <audio ref={remoteAudioElRef} autoPlay playsInline style={{ display: 'none' }} />
      {(currentUser || demoGuestMode || fanGuest) && (
        <Suspense fallback={<div className="wiber-canvas-root" />}>
          <WiberStageCanvas
            audioEngine={audioEngine}
            poseTracker={poseTracker}
            setup={setup}
            venue={venue}
            cameraPreset={cameraPreset}
            lightTheme={lightTheme}
            crowdCount={crowdCount}
            dynamicGrowth={dynamicGrowth}
            lighterMode={lighterMode}
            artistName={artistName}
            stageLogo={stageLogo}
            facePhoto={facePhoto}
            visualsMode={visualsMode}
            fxEvent={fxEvent}
            roomState={roomState}
            roomEmote={roomEmote}
            roomCheer={roomCheer}
            reelsMode={reelsMode}
            onCanvasReady={handleCanvasReady}
            onFrame={handleFrame}
          />
        </Suspense>
      )}

      <BlingLayer frame={frame} hidden={zenMode || (!currentUser && !demoGuestMode && !fanGuest)} />

      <TopBar
        setup={setup}
        venue={venue}
        cameraPreset={cameraPreset}
        onSelectCamera={setCameraPreset}
        reelsMode={reelsMode}
        onToggleReels={handleToggleReels}
        frame={frame}
        recording={recording}
        zenMode={zenMode}
        uiTheme={uiTheme}
        onChangeUiTheme={setUiTheme}
        onToggleZen={handleToggleZen}
        onOpenSettings={handleToggleSettings}
        audienceOnly={isAudience}
        artistName={artistName}
        currentUsername={currentUser?.username}
        onOpenAuth={!currentUser && demoGuestMode ? handleOpenAuth : undefined}
        onLogout={handleLogout}
      />

      <WebcamPip
        poseTracker={poseTracker}
        pose={pose}
        hidden={zenMode || isAudience}
        onStop={handleStopPose}
      />

      <CrowdFeed reactions={reactions} hidden={zenMode} />

      {!zenMode && (
        <FanChatFeed
          open={chatOpen}
          connected={roomState.connected}
          messages={chatMessages}
          onClose={handleCloseChat}
          onOpenRoom={handleOpenRoom}
          onSendChat={roomState.connected ? handleSendChatText : undefined}
        />
      )}

      {!zenMode && (
        <TeleprompterOverlay
          open={prompterOpen}
          text={prompterText}
          speed={prompterSpeed}
          onClose={() => setPrompterOpen(false)}
        />
      )}

      {!zenMode && !isAudience && studioMounted && (
        <Suspense fallback={null}>
        <ArtistStudioPanel
          open={studioOpen}
          onClose={() => setStudioOpen(false)}
          frame={frame}
          venue={venue}
          onSelectVenue={handleSelectVenue}
          difficulty={difficulty}
          onSelectDifficulty={(d) => {
            setDifficulty(d);
            audioEngine.setDifficulty(d);
          }}
          lighterMode={lighterMode}
          onToggleLighterMode={() => setLighterMode((v) => !v)}
          dynamicGrowth={dynamicGrowth}
          onToggleDynamicGrowth={() => setDynamicGrowth((v) => !v)}
          visibleCrowd={visibleCrowd}
          artistName={artistName}
          onChangeArtistName={setArtistName}
          stageLogo={stageLogo}
          onChangeStageLogo={handleChangeStageLogo}
          onPreviewLogo={() => {
            setVisualsMode('logo');
            setCameraPreset('crowd');
          }}
          facePhoto={facePhoto}
          onChangeFacePhoto={handleChangeFacePhoto}
          onPreviewAvatar={() => setCameraPreset('crowd')}
          onTriggerFx={triggerStageFx}
          onResetKey={() => audioEngine.resetKeyEstimate()}
          prompterOpen={prompterOpen}
          onTogglePrompter={() => setPrompterOpen((v) => !v)}
          prompterText={prompterText}
          onChangePrompterText={setPrompterText}
          prompterSpeed={prompterSpeed}
          onChangePrompterSpeed={setPrompterSpeed}
        />
        </Suspense>
      )}

      {!currentUser && !demoGuestMode && !fanGuest && (
        <AuthGateModal
          inviteRoomCode={pendingRoomCode}
          onAuthenticated={(user) => {
            setCurrentUser(user);
            if (artistName === 'FRONTROW LIVE' || !artistName.trim()) {
              setArtistName(user.username.toUpperCase());
            }
            if (!fanJoinName.trim()) {
              setFanJoinName(user.username);
            }
            pushReaction(`Welcome @${user.username}! Backstage pass verified.`, 'hype');
          }}
        />
      )}

      {demoGuestMode && !isActive && !showOnboarding && (
        <div className="demo-launch-float">
          <button
            type="button"
            className="hero-btn primary demo-play-pill"
            onClick={() => void handleWatchDemo()}
          >
            <Play size={18} />
            <span className="hero-btn-text">
              <strong>Play Live 3D Demo</strong>
              <small>Start club audio, lasers, drone cam &amp; crowd hype</small>
            </span>
          </button>
        </div>
      )}

      {currentUser && !isAudience && !pendingRoomCode && showOnboarding && (
        <div className="onboarding-overlay">
          <div className="onboarding-card onboarding-setup-card">
            <div className="onboarding-badge">
              <Sparkles size={14} />
              <span>LIVE STAGE SETUP</span>
            </div>

            <h1>
              Step onto the stage.
              <span className="onboarding-h1-shine">Set your show before you go live.</span>
            </h1>

            <div className="setup-form-grid">
              {/* 1. Stage Name */}
              <div className="setup-field">
                <label className="setup-label" htmlFor="onboarding-stage-name">
                  Stage Name
                </label>
                <input
                  id="onboarding-stage-name"
                  type="text"
                  className="studio-text-input setup-name-input"
                  value={artistName}
                  maxLength={24}
                  placeholder="Enter your DJ / artist name..."
                  onChange={(e) => setArtistName(e.target.value)}
                />
              </div>

              {/* 2. Performer Setup: DJ / Sing / Guitar / Piano / Stand-Up */}
              <div className="setup-field">
                <span className="setup-label">What are you performing?</span>
                <div className="setup-instrument-grid" role="radiogroup" aria-label="Performer Setup">
                  {(
                    [
                      { id: 'dj', label: 'DJ', Icon: Disc3 },
                      { id: 'vocal', label: 'Singer / Vocals', Icon: Mic2 },
                      { id: 'guitar', label: 'Guitar', Icon: Guitar },
                      { id: 'piano', label: 'Piano / Keys', Icon: Piano },
                      { id: 'standup', label: 'Stand-Up', Icon: Drama },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      className={`setup-role-tile ${setup === id ? 'is-active' : ''}`}
                      onClick={() => handleSelectSetup(id)}
                    >
                      <Icon size={18} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Stage Venue & Lighting Theme */}
              <div className="setup-field">
                <span className="setup-label">Stage Theme (Venue)</span>
                <div className="setup-theme-pills" role="radiogroup" aria-label="Venue Theme">
                  {VENUE_SCENARIOS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className={`setup-theme-pill ${venue === v.id ? 'is-active' : ''}`}
                      onClick={() => handleSelectVenue(v.id)}
                      title={v.sub}
                    >
                      {v.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setup-field">
                <span className="setup-label">Lighting Palette</span>
                <div className="setup-theme-pills" role="radiogroup" aria-label="Lighting Theme">
                  {(Object.keys(LIGHT_THEMES) as LightThemeId[]).map((id) => {
                    const t = LIGHT_THEMES[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`setup-light-pill ${lightTheme === id ? 'is-active' : ''}`}
                        onClick={() => setLightTheme(id)}
                      >
                        <i
                          style={{
                            background: `linear-gradient(135deg, ${t.primary}, ${t.secondary})`,
                          }}
                        />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="onboarding-actions">
              {setup === 'dj' ? (
                <>
                  <button
                    type="button"
                    className="hero-btn primary"
                    onClick={() => void handleStartDecks()}
                  >
                    <Disc3 size={18} />
                    <span className="hero-btn-text">
                      <strong>Mix with Built-In Dual Decks</strong>
                      <small>Play &amp; mix tracks directly inside FrontRow</small>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="hero-btn secondary"
                    onClick={() => void handleStartRekordbox()}
                  >
                    <Usb size={18} />
                    <span className="hero-btn-text">
                      <strong>Play with Rekordbox / Serato &amp; Controller</strong>
                      <small>Sync USB MIDI controller + use Rekordbox audio input</small>
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="hero-btn primary"
                  onClick={() => void handleStartMic()}
                >
                  <Mic size={18} />
                  <span className="hero-btn-text">
                    <strong>
                      {setup === 'vocal'
                        ? 'Mic Live — Sing Now'
                        : setup === 'guitar'
                          ? 'Mic Live — Guitar & Audio Interface'
                          : setup === 'piano'
                            ? 'Mic Live — Piano / Keyboard Audio'
                            : 'Mic Live — Start Stand-Up Set'}
                    </strong>
                    <small>
                      {setup === 'vocal'
                        ? 'Sing into your mic with live pitch & key tuner'
                        : setup === 'guitar'
                          ? 'Plug in your guitar audio interface or mic'
                          : setup === 'piano'
                            ? 'Connect keyboard audio interface or mic'
                            : 'Speak into your mic with automatic crowd laughs'}
                    </small>
                  </span>
                </button>
              )}

              <button
                type="button"
                className="hero-btn secondary"
                onClick={() => void handleWatchDemo()}
              >
                <Play size={18} />
                <span className="hero-btn-text">
                  <strong>Watch Demo</strong>
                  <small>Preview the live 3D stage, lighting &amp; crowd energy</small>
                </span>
              </button>
            </div>

            {micError && <div className="error-hint center">{micError}</div>}

            <div className="onboarding-tip">
              <Disc3 size={14} />
              <span>Move mouse in Stage POV to look around • More options live under Settings</span>
            </div>
          </div>
        </div>
      )}

      {/* Show-Ended overlay — displayed when host ends or disconnects while fan is watching */}
      {showEndedBanner && (
        <div className="onboarding-overlay show-ended-overlay" role="dialog" aria-live="assertive" aria-label="Show ended">
          <div className="show-ended-card">
            <div className="show-ended-icon" aria-hidden="true">🎤</div>
            <h2 className="show-ended-title">The Show Has Ended</h2>
            <p className="show-ended-sub">
              {roomShowDetails?.title
                ? `"${roomShowDetails.title}" has wrapped up.`
                : 'The host ended the live room.'}
              {' '}Thanks for being in the crowd!
            </p>
            <div className="show-ended-actions">
              <a href="/" className="hero-btn primary show-ended-btn">
                <span>🎸</span>
                <span>Start Your Own Stage</span>
              </a>
              <button
                type="button"
                className="hero-btn secondary show-ended-btn"
                onClick={() => setShowEndedBanner(false)}
              >
                Stay &amp; Explore
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingRoomCode && !roomState.connected && (
        <div className="onboarding-overlay">
          <form
            className="onboarding-card fan-join-card"
            onSubmit={(e) => {
              e.preventDefault();
              const cleanName = fanJoinName.trim().slice(0, 16);
              if (!cleanName) return;
              try {
                localStorage.setItem('wiber_fan_name_v1', cleanName);
              } catch {
                // ignore storage limits
              }
              roomManagerRef.current?.joinRoom(pendingRoomCode, cleanName, 'fan', {
                joinDetails: {
                  vibeTag: fanJoinVibe,
                  color: fanJoinColor,
                  initialBanner: fanJoinBanner.trim() || null,
                },
              });
              setPendingRoomCode(null);
              setCameraPreset('crowd');
              setChatOpen(true);
              pushReaction(`Welcome @${cleanName}! Joined room ${pendingRoomCode}.`, 'hype');
            }}
          >
            <div className="onboarding-badge">
              <Radio size={14} />
              <span>LIVE ROOM · {pendingRoomCode}</span>
            </div>

            <h1>
              Join the Crowd.
              <span className="onboarding-h1-shine">Just enter your name to step inside.</span>
            </h1>
            <p>
              No account or password needed. Pick a crowd name (vibe badge and 3D banner are optional) so the artist and
              front row know who just arrived.
            </p>

            <div className="setup-form-grid" style={{ textAlign: 'left', marginBottom: 14 }}>
              <div className="setup-field">
                <label className="setup-label" htmlFor="fan-join-name">
                  Crowd Display Name *
                </label>
                <input
                  id="fan-join-name"
                  type="text"
                  className="studio-text-input setup-name-input"
                  value={fanJoinName}
                  maxLength={16}
                  autoFocus
                  required
                  placeholder="Enter your name (e.g. Maya)..."
                  onChange={(e) => setFanJoinName(e.target.value)}
                />
              </div>

              <div className="room-details-grid">
                <div className="setup-field">
                  <label className="setup-label" htmlFor="fan-join-vibe">
                    Your Crowd Vibe
                  </label>
                  <select
                    id="fan-join-vibe"
                    className="studio-select"
                    value={fanJoinVibe}
                    onChange={(e) => setFanJoinVibe(e.target.value)}
                  >
                    <option value="Front Row Hype">Front Row Hype</option>
                    <option value="Chill Listener">Chill Listener</option>
                    <option value="VIP Supporter">VIP Supporter</option>
                    <option value="Song Requests">Song Requests</option>
                  </select>
                </div>

                <div className="setup-field">
                  <span className="setup-label">Avatar Glow Color</span>
                  <div className="room-color-row">
                    {(['#00f0ff', '#ff2e93', '#fbbf24', '#34d399', '#a78bfa', '#38bdf8'] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`room-color-dot ${fanJoinColor === c ? 'is-active' : ''}`}
                        style={{ background: c }}
                        onClick={() => setFanJoinColor(c)}
                        aria-label={`Select color ${c}`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="setup-field">
                <label className="setup-label" htmlFor="fan-join-banner">
                  Opening 3D Banner (Optional)
                </label>
                <input
                  id="fan-join-banner"
                  type="text"
                  className="studio-text-input"
                  value={fanJoinBanner}
                  maxLength={22}
                  placeholder="e.g. DROP IT! or ONE MORE!"
                  onChange={(e) => setFanJoinBanner(e.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              className="hero-btn primary"
              disabled={!fanJoinName.trim()}
            >
              <Sparkles size={18} />
              <span>Step into the Crowd</span>
            </button>
          </form>
        </div>
      )}

      {!zenMode && !isAudience && setup === 'dj' && mixerSnapshot && decksMounted && (
        <Suspense fallback={null}>
        <DjDeckConsole
          mixer={mixerSnapshot}
          open={mixerOpen && sourceMode === 'decks'}
          onClose={() => setMixerOpen(false)}
          onTogglePlay={(id: DeckId) => applyDeckCommand({ type: 'play', deckId: id }, true)}
          onCue={(id: DeckId) => applyDeckCommand({ type: 'cue', deckId: id }, true)}
          onSeek={(id: DeckId, sec: number) => applyDeckCommand({ type: 'seek', deckId: id, seconds: sec }, true)}
          onSetRate={(id: DeckId, r: number) => applyDeckCommand({ type: 'rate', deckId: id, rate: r }, true)}
          onSetVolume={(id: DeckId, v: number) => applyDeckCommand({ type: 'volume', deckId: id, volume: v }, true)}
          onSetEq={(id: DeckId, band, val: number) => applyDeckCommand({ type: 'eq', deckId: id, band, value: val }, true)}
          onSetFilter={(id: DeckId, val: number) => applyDeckCommand({ type: 'filter', deckId: id, value: val }, true)}
          onSetCrossfader={(val: number) => applyDeckCommand({ type: 'crossfader', value: val }, true)}
          onLoadFile={(id: DeckId, file: File) => {
            void audioEngine.loadDeckFile(id, file).then(() => {
              syncMixerSnapshot();
              pushReaction(`Deck ${id}: Loaded ${file.name}`, 'hype');
            });
          }}
          onLoadDemo={(id: DeckId, trackId: DemoTrackId) =>
            applyDeckCommand({ type: 'loadDemo', deckId: id, trackId }, true)
          }
          onTriggerFx={(fx) => applyDeckCommand({ type: 'djFx', fx }, true)}
          onBeginScratch={(id: DeckId) => applyDeckCommand({ type: 'scratchBegin', deckId: id }, true)}
          onMoveScratch={(id: DeckId, delta: number) => applyDeckCommand({ type: 'scratchMove', deckId: id, delta }, true)}
          onEndScratch={(id: DeckId) => applyDeckCommand({ type: 'scratchEnd', deckId: id }, true)}
        />
        </Suspense>
      )}

      {!zenMode && isAudience && (
        <>
          {bannerOpen && (
            <div className="audience-banner-popover" role="dialog" aria-label="Crowd Banner">
              <div className="audience-banner-header">
                <span>Raise a 3D Banner Above Your Avatar</span>
                <button
                  type="button"
                  className="ghost-mini-btn"
                  onClick={() => handleApplyBanner(null)}
                >
                  Lower
                </button>
              </div>
              <div className="audience-banner-presets">
                {(setup === 'standup'
                  ? (['😂 TOO FUNNY', '👏 BRAVO!', 'ONE MORE!', '❤️ LOVE THIS'] as const)
                  : (['DROP IT!', 'ONE MORE!', '🔥 FIRE', 'LOVE THIS'] as const)
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="audience-preset-chip"
                    onClick={() => handleApplyBanner(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <form
                className="fan-chat-input-row"
                style={{ borderTop: 'none', padding: 0 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  handleApplyBanner(bannerDraft);
                }}
              >
                <input
                  type="text"
                  className="fan-chat-input"
                  value={bannerDraft}
                  maxLength={28}
                  placeholder="Custom banner text..."
                  onChange={(e) => setBannerDraft(e.target.value)}
                />
                <button type="submit" className="ghost-mini-btn is-active">
                  Raise
                </button>
              </form>
            </div>
          )}

          <div className="audience-bar" aria-label="Audience Live Controls">
            {remoteAudioStream && (
              <>
                <button
                  type="button"
                  className={`audience-action-btn ${audioUnlockNeeded ? 'audio-unlock' : !remoteAudioMuted ? 'is-active' : ''}`}
                  onClick={handleToggleRemoteAudio}
                  title={audioUnlockNeeded ? 'Click to enable live audio' : remoteAudioMuted ? 'Unmute live audio' : 'Mute live audio'}
                >
                  {audioUnlockNeeded || !remoteAudioMuted ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  <span>
                    {audioUnlockNeeded
                      ? 'Tap for Live Audio'
                      : remoteAudioMuted
                        ? 'Unmute'
                        : 'Live Audio'}
                  </span>
                </button>
                <span className="audience-divider" aria-hidden="true" />
              </>
            )}

            {setup === 'standup' ? (
              <div className="audience-bar-group" aria-label="Stand-Up Audience Reactions">
                <button
                  type="button"
                  className="audience-action-btn laugh"
                  onClick={() => handleSendFanCheer('laugh')}
                  title="Laugh out loud"
                >
                  <Smile size={14} />
                  <span>Laugh</span>
                </button>
                <button
                  type="button"
                  className="audience-action-btn clap"
                  onClick={() => handleSendFanCheer('clap')}
                  title="Clap & applaud"
                >
                  <Hand size={14} />
                  <span>Clap</span>
                </button>
                <button
                  type="button"
                  className="audience-action-btn whistle"
                  onClick={() => handleSendFanCheer('whistle')}
                  title="Whistle for the performer"
                >
                  <Megaphone size={14} />
                  <span>Whistle</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="audience-action-btn cheer"
                onClick={() => handleSendFanCheer('cheer')}
              >
                <Sparkles size={14} />
                <span>Cheer</span>
              </button>
            )}

            <button
              type="button"
              className={`audience-action-btn ${roomState.selfBanner ? 'is-active' : ''}`}
              onClick={() => setBannerOpen((v) => !v)}
              title={roomState.selfBanner ? `Banner active: "${roomState.selfBanner}" (click to edit or lower)` : 'Raise a 3D Banner'}
            >
              <Flag size={14} />
              <span>{roomState.selfBanner ? 'Banner On' : 'Raise Banner'}</span>
            </button>

            <span className="audience-divider" aria-hidden="true" />

            <div className="audience-bar-group" aria-label="Crowd Reactions">
              {(setup === 'standup'
                ? (['😂', '👏', '🥳', '🔥', '❤️'] as const)
                : (['🔥', '🙌', '⚡', '🎉', '❤️'] as const)
              ).map((em) => (
                <button
                  key={em}
                  type="button"
                  className="room-emote-btn"
                  onClick={() => handleSendRoomEmote(em)}
                  title={`Send ${em}`}
                >
                  {em}
                </button>
              ))}
            </div>

            <span className="audience-divider" aria-hidden="true" />

            <button
              type="button"
              className={`audience-action-btn ${chatOpen ? 'is-active' : ''}`}
              onClick={() => setChatOpen((v) => !v)}
            >
              <MessageSquare size={14} />
              <span>Chat</span>
            </button>

            <button
              type="button"
              className="audience-action-btn"
              onClick={() => setRoomModalOpen(true)}
            >
              <Radio size={14} />
              <span>
                Live Room{roomState.peers.length > 0 ? ` (${roomState.peers.length + 1})` : ''}
              </span>
            </button>
          </div>
        </>
      )}

      {!zenMode && !isAudience && (
        <ControlDock
          setup={setup}
          onSelectSetup={handleSelectSetup}
          venue={venue}
          onSelectVenue={handleSelectVenue}
          artistName={artistName}
          onChangeArtistName={setArtistName}
          settingsOpen={settingsOpen}
          onToggleSettings={() => setSettingsOpen((v) => !v)}
          onCloseSettings={() => setSettingsOpen(false)}
          onOpenOnboarding={() => setShowOnboarding(true)}
          sourceMode={sourceMode}
          isActive={isActive}
          micError={micError}
          devices={devices}
          selectedDeviceId={selectedDeviceId}
          onSelectDevice={(id) => void handleSelectDevice(id)}
          onStartMic={() => void handleStartMic()}
          onStartGroove={(s) => void handleStartGroove(s)}
          onStartDecks={() => void handleStartDecks()}
          onStopAudio={handleStopAudio}
          mixerOpen={mixerOpen}
          onToggleMixerOpen={() => setMixerOpen((v) => !v)}
          mixerSnapshot={mixerSnapshot}
          midiStatus={midiStatus}
          onOpenMidiModal={() => setMidiModalOpen(true)}
          grooveStyle={grooveStyle}
          grooveBpm={grooveBpm}
          onChangeGrooveStyle={(s) => {
            setGrooveStyle(s);
            audioEngine.setGrooveStyle(s);
            if (s === 'house') setGrooveBpm(124);
            if (s === 'techno') setGrooveBpm(132);
            if (s === 'hiphop') setGrooveBpm(94);
            if (s === 'lofi') setGrooveBpm(84);
            if (s === 'metronome') setGrooveBpm(100);
            if (sourceMode !== 'groove' || !isActive) {
              void handleStartGroove(s);
            }
          }}
          onChangeGrooveBpm={(bpm) => {
            setGrooveBpm(bpm);
            audioEngine.setGrooveBpm(bpm);
          }}
          inputGain={inputGain}
          onChangeInputGain={(v) => {
            setInputGain(v);
            audioEngine.setGain(v);
          }}
          crowdVolume={crowdVolume}
          onChangeCrowdVolume={(v) => {
            setCrowdVolume(v);
            audioEngine.setCrowdVolume(v);
          }}
          micMonitoring={micMonitoring}
          onToggleMonitoring={() => {
            const next = !micMonitoring;
            setMicMonitoring(next);
            audioEngine.setMicMonitoring(next);
          }}
          crowdCount={crowdCount}
          visibleCrowd={visibleCrowd}
          onChangeCrowdCount={setCrowdCount}
          lightTheme={lightTheme}
          onSelectTheme={setLightTheme}
          onTriggerCheer={() => {
            if (setup === 'standup') {
              triggerStandupLaugh('roar', 1.15);
            } else {
              audioEngine.triggerCheerBurst(1.2);
              pushReaction('Crowd erupts in cheers!', 'drop');
            }
          }}
          autoLaugh={autoLaugh}
          onToggleAutoLaugh={() => setAutoLaugh((v) => !v)}
          onTriggerLaugh={() => triggerStandupLaugh('laugh', 1.0, 'manual cue')}
          poseActive={pose.active}
          poseLoading={poseLoading}
          poseError={poseError}
          onTogglePose={() => void handleTogglePose()}
          studioOpen={studioOpen}
          onToggleStudio={() => setStudioOpen((v) => !v)}
          chatOpen={chatOpen}
          onToggleChat={() => setChatOpen((v) => !v)}
          visualsMode={visualsMode}
          onToggleVisualsMode={() => setVisualsMode((m) => (m === 'visuals' ? 'logo' : 'visuals'))}
          roomConnected={roomState.connected}
          roomPeerCount={roomState.peers.length}
          onOpenRoomModal={() => setRoomModalOpen(true)}
          recording={recording}
          onToggleRecord={() => void handleToggleRecord()}
          reelsMode={reelsMode}
          onToggleReels={handleToggleReels}
          frame={frame}
        />
      )}

      {gigReport && (
        <Suspense fallback={null}>
          <GigReportModal report={gigReport} setup={setup} onClose={() => setGigReport(null)} />
        </Suspense>
      )}

      {!isAudience && midiMounted && (
      <Suspense fallback={null}>
      <MidiMapperPanel
        open={midiModalOpen}
        status={midiStatus}
        bindings={midiBindings}
        onClose={() => {
          midiController.cancelLearn();
          setMidiModalOpen(false);
        }}
        onConnect={() => {
          void midiController.connect().then(() => {
            void handleStartDecks();
          });
        }}
        onDisconnect={() => midiController.disconnect()}
        onStartLearn={(target) => midiController.startLearn(target)}
        onCancelLearn={() => midiController.cancelLearn()}
        onToggleInvert={(target) => midiController.toggleInvert(target)}
        onRemoveBinding={(target) => midiController.removeBinding(target)}
        onResetFlx4={() => midiController.resetToDdjFlx4Preset()}
        onClearAll={() => midiController.clearBindings()}
        externalSync={externalSync}
        onToggleExternalSync={() => {
          const next = !externalSync;
          externalSyncRef.current = next;
          setExternalSync(next);
          audioEngine.setExternalMidiMirror(next);
          if (next) {
            void audioEngine.ensureMixerForExternalSync().then(() => {
              syncMixerSnapshot();
              pushReaction('Rekordbox Sync ON — MIDI controls mirror 3D decks silently!', 'chill');
            });
          } else {
            pushReaction('Rekordbox Sync OFF — FrontRow deck audio enabled.', 'chill');
          }
        }}
      />
      </Suspense>
      )}

      {roomMounted && (
        <Suspense fallback={null}>
          <LiveRoomModal
            open={roomModalOpen}
            onClose={() => setRoomModalOpen(false)}
            roomState={roomState}
            defaultArtistName={artistName}
            defaultUsername={currentUser?.username}
            onJoinRoom={(code, name, role, details) => {
              if (details?.showDetails) {
                setRoomShowDetails(details.showDetails);
              }
              roomManagerRef.current?.joinRoom(code, name, role, details);
              setShowOnboarding(false);
              if (role === 'fan') {
                setCameraPreset('crowd');
                setChatOpen(true);
              } else {
                syncBroadcastStream();
              }
            }}
            onLeaveRoom={() => {
              roomManagerRef.current?.leaveRoom();
              setRoomShowDetails(null);
              setBannerOpen(false);
              setChatMessages([]);
            }}
            onUpdateIdentity={(name, role) => {
              roomManagerRef.current?.updateIdentity(name, role);
              if (role === 'fan') {
                setCameraPreset('crowd');
              } else {
                setBannerOpen(false);
                syncBroadcastStream();
              }
            }}
            onGetInviteUrl={() => roomManagerRef.current?.getInviteUrl() ?? ''}
            onSendEmote={handleSendRoomEmote}
            onCreateOffer={() => roomManagerRef.current!.createWebRtcOffer()}
            onAcceptOffer={(token) => roomManagerRef.current!.acceptOfferAndCreateAnswer(token)}
            onAcceptAnswer={(token) => roomManagerRef.current!.acceptWebRtcAnswer(token)}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
