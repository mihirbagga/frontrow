import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  Globe,
  Link2,
  LogOut,
  Music,
  Radio,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { generateRoomCode } from '../multiplayer/LiveRoomManager';
import type {
  RoomEmoteType,
  RoomJoinDetails,
  RoomRole,
  RoomShowDetails,
  RoomState,
} from '../types/wiber';

interface LiveRoomModalProps {
  open: boolean;
  onClose: () => void;
  roomState: RoomState;
  defaultArtistName?: string;
  defaultUsername?: string;
  onJoinRoom: (
    code: string,
    name: string,
    role: RoomRole,
    details?: { showDetails?: RoomShowDetails; joinDetails?: RoomJoinDetails },
  ) => void;
  onLeaveRoom: () => void;
  onUpdateIdentity: (name: string, role: RoomRole) => void;
  onGetInviteUrl: () => string;
  onSendEmote: (emote: RoomEmoteType) => void;
  onCreateOffer: () => Promise<string>;
  onAcceptOffer: (offerToken: string) => Promise<string>;
  onAcceptAnswer: (answerToken: string) => Promise<void>;
}

const ROLES: Array<{ id: RoomRole; label: string; desc: string }> = [
  { id: 'host', label: 'Create Room (Artist)', desc: 'Set show details & host live stage' },
  { id: 'fan', label: 'Join Room (Audience)', desc: 'Check in, cheer & raise 3D banners' },
];

const SHOW_GENRES = [
  'House / EDM',
  'Acoustic / Vocal',
  'Rock / Live Band',
  'Jazz / Lounge',
  'Hip-Hop / Beats',
  'Stand-Up / Spoken',
] as const;

const FAN_VIBE_TAGS = [
  'Front Row Hype',
  'Chill Listener',
  'VIP Supporter',
  'Song Requests',
] as const;

const AVATAR_COLORS = ['#00f0ff', '#ff2e93', '#fbbf24', '#34d399', '#a78bfa', '#38bdf8'] as const;

const BANNER_PRESETS = ['DROP IT!', 'ONE MORE!', '🔥 FIRE', 'LOVE THIS'] as const;

const EMOTES: RoomEmoteType[] = ['🔥', '🙌', '⚡', '🎉', '❤️'];

export function LiveRoomModal({
  open,
  onClose,
  roomState,
  defaultArtistName,
  defaultUsername,
  onJoinRoom,
  onLeaveRoom,
  onUpdateIdentity,
  onGetInviteUrl,
  onSendEmote,
  onCreateOffer,
  onAcceptOffer,
  onAcceptAnswer,
}: LiveRoomModalProps) {
  const [name, setName] = useState(
    roomState.selfName && roomState.selfName !== 'Live Artist'
      ? roomState.selfName
      : defaultArtistName || defaultUsername || 'Live Artist',
  );
  const [role, setRole] = useState<RoomRole>(roomState.selfRole);
  const [joinCode, setJoinCode] = useState(roomState.roomCode || '');

  // Pre-creation host details
  const [showTitle, setShowTitle] = useState('');
  const [showGenre, setShowGenre] = useState<string>(SHOW_GENRES[0]);
  const [welcomeNote, setWelcomeNote] = useState('');

  // Pre-join audience details
  const [fanVibe, setFanVibe] = useState<string>(FAN_VIBE_TAGS[0]);
  const [fanColor, setFanColor] = useState<string>(AVATAR_COLORS[0]);
  const [initialBanner, setInitialBanner] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const [p2pOpen, setP2pOpen] = useState(false);
  const [offerOut, setOfferOut] = useState('');
  const [offerIn, setOfferIn] = useState('');
  const [answerOut, setAnswerOut] = useState('');
  const [answerIn, setAnswerIn] = useState('');
  const [p2pStatus, setP2pStatus] = useState<string | null>(null);
  const [p2pError, setP2pError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (!roomState.connected) {
      if (role === 'host' && (!name.trim() || name === 'Audience Fan')) {
        setName(defaultArtistName || defaultUsername || 'Live Artist');
      } else if (role === 'fan' && (!name.trim() || name === 'Live Artist')) {
        setName(defaultUsername || '');
      }
    }
  }, [open, role, roomState.connected, defaultArtistName, defaultUsername, name]);

  if (!open) return null;

  const copyText = (text: string, tag: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedTag(tag);
      window.setTimeout(() => setCopiedTag(null), 1800);
    });
  };

  const handleRolePick = (nextRole: RoomRole) => {
    setRole(nextRole);
    setFormError(null);
    if (nextRole === 'fan' && name.trim() === 'Live Artist') {
      setName(defaultUsername || '');
    } else if (nextRole === 'host' && !name.trim()) {
      setName(defaultArtistName || defaultUsername || 'Live Artist');
    }
    if (roomState.connected && name.trim()) {
      onUpdateIdentity(name, nextRole);
    }
  };

  const handleCreateRoom = () => {
    const cleanName = name.trim();
    const cleanTitle = showTitle.trim();
    if (!cleanName) {
      setFormError('Enter your artist or host display name before creating a room.');
      return;
    }
    if (!cleanTitle) {
      setFormError('Give your live room a show title (e.g. "Midnight House Set") so fans know what is playing.');
      return;
    }
    setFormError(null);
    onJoinRoom(generateRoomCode(), cleanName, 'host', {
      showDetails: {
        title: cleanTitle.slice(0, 48),
        genre: showGenre,
        welcomeNote: welcomeNote.trim().slice(0, 90),
      },
    });
  };

  const handleJoinCrowd = () => {
    const cleanCode = joinCode.trim().toUpperCase();
    const cleanName = name.trim();
    if (!cleanCode) {
      setFormError('Enter a room code (e.g. FRONTROW-XXXX) to join.');
      return;
    }
    if (!cleanName || cleanName === 'Live Artist') {
      setFormError('Please enter your display name so the artist can see you in the crowd.');
      return;
    }
    setFormError(null);
    onJoinRoom(cleanCode, cleanName, 'fan', {
      joinDetails: {
        vibeTag: fanVibe,
        color: fanColor,
        initialBanner: initialBanner.trim() || null,
      },
    });
  };

  const handleCreateOffer = async () => {
    setP2pError(null);
    setP2pStatus('Generating WebRTC Offer...');
    try {
      const token = await onCreateOffer();
      setOfferOut(token);
      setP2pStatus('Offer ready — send to friend & paste their Answer below.');
    } catch (err) {
      setP2pError(err instanceof Error ? err.message : 'Failed to create WebRTC Offer.');
      setP2pStatus(null);
    }
  };

  const handleAcceptOffer = async () => {
    setP2pError(null);
    setP2pStatus('Joining remote show & generating Answer...');
    try {
      const ans = await onAcceptOffer(offerIn);
      setAnswerOut(ans);
      setP2pStatus('Answer created — send this code back to the Artist!');
    } catch (err) {
      setP2pError(err instanceof Error ? err.message : 'Invalid Offer code.');
      setP2pStatus(null);
    }
  };

  const handleAcceptAnswer = async () => {
    setP2pError(null);
    try {
      await onAcceptAnswer(answerIn);
      setAnswerIn('');
      setP2pStatus('P2P WebRTC link active!');
    } catch (err) {
      setP2pError(err instanceof Error ? err.message : 'Invalid Answer code.');
    }
  };

  return (
    <div className="midi-modal-backdrop" onClick={onClose}>
      <div
        className="midi-modal live-room-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Live Room"
      >
        <div className="midi-modal-header">
          <div className="midi-title-cluster">
            <Users size={17} />
            <div>
              <h2>Live Room</h2>
              <p>
                {roomState.connected
                  ? 'Live session active — invite friends or interact with the front row.'
                  : 'Enter your show or audience details before creating or joining a Live Room.'}
              </p>
            </div>
          </div>

          <button type="button" className="pip-close-btn" onClick={onClose} title="Close">
            <X size={15} />
          </button>
        </div>

        {/* Identity & Role */}
        <div className="room-card">
          <div className="room-row-split">
            <label className="studio-field" style={{ flex: 1 }}>
              <span className="studio-sub-label">
                {role === 'host' ? 'Artist / Host Name' : 'Your Crowd Display Name'}
              </span>
              <input
                type="text"
                className="studio-text-input"
                maxLength={16}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFormError(null);
                  if (roomState.connected && e.target.value.trim()) {
                    onUpdateIdentity(e.target.value, role);
                  }
                }}
                placeholder={role === 'fan' ? 'Enter your name...' : 'Stage / DJ name...'}
              />
            </label>

            <div className="studio-field" style={{ flex: 1.5 }}>
              <span className="studio-sub-label">Room Action</span>
              <div className="room-roles-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                {ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`room-role-btn ${role === r.id ? 'is-active' : ''}`}
                    onClick={() => handleRolePick(r.id)}
                    title={r.desc}
                  >
                    <strong>{r.label}</strong>
                    <span>{r.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {!roomState.connected ? (
            role === 'host' ? (
              <div className="room-details-form">
                <div className="room-details-grid">
                  <label className="studio-field">
                    <span className="studio-sub-label">Show / Room Title *</span>
                    <input
                      type="text"
                      className="studio-text-input"
                      maxLength={48}
                      value={showTitle}
                      onChange={(e) => {
                        setShowTitle(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="e.g. Midnight House Session"
                    />
                  </label>

                  <label className="studio-field">
                    <span className="studio-sub-label">Genre / Set Vibe</span>
                    <select
                      className="studio-select"
                      value={showGenre}
                      onChange={(e) => setShowGenre(e.target.value)}
                    >
                      {SHOW_GENRES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="studio-field" style={{ marginTop: 8 }}>
                  <span className="studio-sub-label">Welcome Note for Audience (Optional)</span>
                  <input
                    type="text"
                    className="studio-text-input"
                    maxLength={90}
                    value={welcomeNote}
                    onChange={(e) => setWelcomeNote(e.target.value)}
                    placeholder="e.g. Requests open in chat — raise a 3D banner!"
                  />
                </label>

                {formError && <div className="error-hint" style={{ marginTop: 8 }}>{formError}</div>}

                <div className="room-connect-row">
                  <button
                    type="button"
                    className="action-btn is-live"
                    onClick={handleCreateRoom}
                  >
                    <Radio size={14} />
                    <span>Create Room &amp; Go Live</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="room-details-form">
                <div className="room-details-grid">
                  <label className="studio-field">
                    <span className="studio-sub-label">Room Code *</span>
                    <input
                      type="text"
                      className="studio-text-input room-code-input"
                      style={{ maxWidth: '100%' }}
                      value={joinCode}
                      onChange={(e) => {
                        setJoinCode(e.target.value.toUpperCase());
                        setFormError(null);
                      }}
                      placeholder="FRONTROW-XXXX"
                      maxLength={14}
                    />
                  </label>

                  <label className="studio-field">
                    <span className="studio-sub-label">Your Crowd Vibe</span>
                    <select
                      className="studio-select"
                      value={fanVibe}
                      onChange={(e) => setFanVibe(e.target.value)}
                    >
                      {FAN_VIBE_TAGS.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="room-details-grid" style={{ marginTop: 8 }}>
                  <div className="studio-field">
                    <span className="studio-sub-label">Avatar Glow Color</span>
                    <div className="room-color-row">
                      {AVATAR_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`room-color-dot ${fanColor === c ? 'is-active' : ''}`}
                          style={{ background: c }}
                          onClick={() => setFanColor(c)}
                          title={`Select ${c}`}
                          aria-label={`Select color ${c}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="studio-field">
                    <span className="studio-sub-label">Opening 3D Banner (Optional)</span>
                    <input
                      type="text"
                      className="studio-text-input"
                      maxLength={22}
                      value={initialBanner}
                      onChange={(e) => setInitialBanner(e.target.value)}
                      placeholder="e.g. DROP IT! or ONE MORE!"
                    />
                  </div>
                </div>

                <div className="audience-banner-presets" style={{ marginTop: 6 }}>
                  {BANNER_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`audience-preset-chip ${initialBanner === preset ? 'is-active' : ''}`}
                      onClick={() => setInitialBanner((prev) => (prev === preset ? '' : preset))}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {formError && <div className="error-hint" style={{ marginTop: 8 }}>{formError}</div>}

                <div className="room-connect-row">
                  <button
                    type="button"
                    className="action-btn is-live"
                    onClick={handleJoinCrowd}
                  >
                    <Link2 size={14} />
                    <span>Join Crowd</span>
                  </button>
                </div>
              </div>
            )
          ) : (
            <>
              {roomState.showDetails?.title && (
                <div className="room-show-banner">
                  <div className="room-show-title-row">
                    <Music size={13} />
                    <strong>{roomState.showDetails.title}</strong>
                    <span className="room-genre-pill">{roomState.showDetails.genre}</span>
                  </div>
                  {roomState.showDetails.welcomeNote && (
                    <p className="room-show-note">{roomState.showDetails.welcomeNote}</p>
                  )}
                </div>
              )}

              <div className="room-active-bar">
                <div className="room-code-stack">
                  <div className="room-code-pill">
                    <span className="rec-dot" style={{ background: '#34d399', boxShadow: '0 0 8px #34d399' }} />
                    <span>ROOM: {roomState.roomCode}</span>
                  </div>
                  <span className={`room-signal-pill is-${roomState.signalStatus}`}>
                    {roomState.signalStatus === 'live'
                      ? roomState.audioStreamActive
                        ? 'LIVE SERVER · AUDIO STREAM ON'
                        : 'LIVE SERVER · CROSS-DEVICE READY'
                      : roomState.signalStatus === 'connecting'
                        ? 'CONNECTING TO LIVE SERVER...'
                        : 'LOCAL TABS MODE (USE P2P BELOW FOR REMOTE)'}
                  </span>
                </div>

                <div className="room-invite-btns">
                  <button
                    type="button"
                    className="ghost-mini-btn is-active"
                    onClick={() => copyText(onGetInviteUrl(), 'invite')}
                  >
                    {copiedTag === 'invite' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedTag === 'invite' ? 'Audience Link Copied!' : 'Copy Audience Invite Link'}</span>
                  </button>

                  <button
                    type="button"
                    className="ghost-mini-btn"
                    onClick={onLeaveRoom}
                    title="Leave Live Room"
                  >
                    <LogOut size={12} />
                    <span>Leave Room</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Live Audience Roster & Emotes */}
        {roomState.connected && (
          <div className="room-card">
            <div className="room-row-split" style={{ alignItems: 'center' }}>
              <div>
                <div className="studio-sub-label">
                  Live in Room ({roomState.peers.length + 1})
                </div>
                <div className="room-roster">
                  <span className="room-peer-chip is-self">
                    <strong>{roomState.selfName}</strong>
                    <em>
                      {roomState.selfRole === 'host'
                        ? 'ARTIST (You)'
                        : `${roomState.selfVibeTag || 'AUDIENCE'} (You)`}
                    </em>
                  </span>
                  {roomState.peers.map((p) => (
                    <span key={p.id} className="room-peer-chip">
                      <i style={{ background: p.color }} />
                      <strong>{p.name}</strong>
                      <em>{p.role === 'host' ? 'ARTIST' : p.vibeTag || 'FAN'}</em>
                      {p.bannerText && (
                        <span className="room-banner-badge">
                          <Flag size={10} /> {p.bannerText}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="studio-sub-label">
                  <Sparkles size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Quick Stage Reaction
                </div>
                <div className="room-emote-row">
                  {EMOTES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      className="room-emote-btn"
                      onClick={() => onSendEmote(em)}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Serverless Remote WebRTC P2P Handshake */}
        <div className="room-card">
          <button
            type="button"
            className="room-p2p-toggle"
            onClick={() => setP2pOpen((v) => !v)}
          >
            <Globe size={14} />
            <span>
              Remote Cross-Device P2P (WebRTC){' '}
              {roomState.p2pConnectedCount > 0 ? `• ${roomState.p2pConnectedCount} Linked` : '— Optional'}
            </span>
            <em>{p2pOpen ? 'Hide' : 'Expand'}</em>
          </button>

          {p2pOpen && (
            <div className="room-p2p-body">
              <div className="room-p2p-col">
                <div className="studio-sub-label">Artist: Step 1 · Create Offer Code</div>
                <div className="btn-row">
                  <button type="button" className="ghost-mini-btn is-active" onClick={() => void handleCreateOffer()}>
                    Create Offer
                  </button>
                  {offerOut && (
                    <button type="button" className="ghost-mini-btn" onClick={() => copyText(offerOut, 'offer')}>
                      {copiedTag === 'offer' ? 'Copied!' : 'Copy Offer'}
                    </button>
                  )}
                </div>
                {offerOut && (
                  <textarea className="room-signal-box" readOnly value={offerOut} rows={2} />
                )}

                <div className="studio-sub-label" style={{ marginTop: 6 }}>
                  Artist: Step 2 · Paste Fan&apos;s Answer
                </div>
                <div className="btn-row">
                  <input
                    type="text"
                    className="studio-text-input"
                    value={answerIn}
                    onChange={(e) => setAnswerIn(e.target.value)}
                    placeholder="Paste Answer code..."
                  />
                  <button type="button" className="ghost-mini-btn" onClick={() => void handleAcceptAnswer()}>
                    Connect
                  </button>
                </div>
              </div>

              <div className="room-p2p-col">
                <div className="studio-sub-label">Fan: Paste Artist Offer → Get Answer</div>
                <div className="btn-row">
                  <input
                    type="text"
                    className="studio-text-input"
                    value={offerIn}
                    onChange={(e) => setOfferIn(e.target.value)}
                    placeholder="Paste Artist Offer code..."
                  />
                  <button type="button" className="ghost-mini-btn is-active" onClick={() => void handleAcceptOffer()}>
                    Accept
                  </button>
                </div>
                {answerOut && (
                  <>
                    <div className="btn-row" style={{ marginTop: 4 }}>
                      <span className="studio-sub-label">Send Answer Back to Artist:</span>
                      <button type="button" className="ghost-mini-btn" onClick={() => copyText(answerOut, 'ans')}>
                        {copiedTag === 'ans' ? 'Copied!' : 'Copy Answer'}
                      </button>
                    </div>
                    <textarea className="room-signal-box" readOnly value={answerOut} rows={2} />
                  </>
                )}
              </div>

              {p2pStatus && <div className="sub-hint">{p2pStatus}</div>}
              {p2pError && <div className="error-hint">{p2pError}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
