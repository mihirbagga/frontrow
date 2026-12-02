import { useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  Globe,
  Link2,
  LogOut,
  Radio,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { generateRoomCode } from '../multiplayer/LiveRoomManager';
import type { RoomEmoteType, RoomRole, RoomState } from '../types/wiber';

interface LiveRoomModalProps {
  open: boolean;
  onClose: () => void;
  roomState: RoomState;
  onJoinRoom: (code: string, name: string, role: RoomRole) => void;
  onLeaveRoom: () => void;
  onUpdateIdentity: (name: string, role: RoomRole) => void;
  onGetInviteUrl: () => string;
  onSendEmote: (emote: RoomEmoteType) => void;
  onCreateOffer: () => Promise<string>;
  onAcceptOffer: (offerToken: string) => Promise<string>;
  onAcceptAnswer: (answerToken: string) => Promise<void>;
}

const ROLES: Array<{ id: RoomRole; label: string; desc: string }> = [
  { id: 'host', label: 'Artist Live (Host)', desc: 'Control stage, music, lights & FX' },
  { id: 'fan', label: 'Audience (Crowd)', desc: 'Watch Crowd View, cheer, react & raise banners' },
];

const EMOTES: RoomEmoteType[] = ['🔥', '🙌', '⚡', '🎉', '❤️'];

export function LiveRoomModal({
  open,
  onClose,
  roomState,
  onJoinRoom,
  onLeaveRoom,
  onUpdateIdentity,
  onGetInviteUrl,
  onSendEmote,
  onCreateOffer,
  onAcceptOffer,
  onAcceptAnswer,
}: LiveRoomModalProps) {
  const [name, setName] = useState(roomState.selfName || 'Live Artist');
  const [role, setRole] = useState<RoomRole>(roomState.selfRole);
  const [joinCode, setJoinCode] = useState(roomState.roomCode || '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const [p2pOpen, setP2pOpen] = useState(false);
  const [offerOut, setOfferOut] = useState('');
  const [offerIn, setOfferIn] = useState('');
  const [answerOut, setAnswerOut] = useState('');
  const [answerIn, setAnswerIn] = useState('');
  const [p2pStatus, setP2pStatus] = useState<string | null>(null);
  const [p2pError, setP2pError] = useState<string | null>(null);

  if (!open) return null;

  const copyText = (text: string, tag: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedTag(tag);
      window.setTimeout(() => setCopiedTag(null), 1800);
    });
  };

  const handleRolePick = (nextRole: RoomRole) => {
    setRole(nextRole);
    setNameError(null);
    if (nextRole === 'fan' && name.trim() === 'Live Artist') {
      setName('');
    }
    if (roomState.connected && name.trim()) {
      onUpdateIdentity(name, nextRole);
    }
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
                Go live as the Artist controlling all stage settings, or share the link so friends
                join your front-row Crowd View to react, cheer, and raise custom banners.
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
              <span className="studio-sub-label">Your Display Name</span>
              <input
                type="text"
                className="studio-text-input"
                maxLength={16}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError(null);
                  if (roomState.connected && e.target.value.trim()) {
                    onUpdateIdentity(e.target.value, role);
                  }
                }}
                placeholder={role === 'fan' ? 'Enter your name...' : 'Live Artist'}
              />
            </label>

            <div className="studio-field" style={{ flex: 1.5 }}>
              <span className="studio-sub-label">Mode</span>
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

          {nameError && <div className="error-hint" style={{ marginTop: 8 }}>{nameError}</div>}

          {!roomState.connected ? (
            <div className="room-connect-row">
              <button
                type="button"
                className="action-btn is-live"
                onClick={() => onJoinRoom(generateRoomCode(), name.trim() || 'Live Artist', 'host')}
              >
                <Radio size={14} />
                <span>Go Live (Create Room)</span>
              </button>

              <span className="room-or">or join a set:</span>

              <input
                type="text"
                className="studio-text-input room-code-input"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="FRONTROW-XXXX"
                maxLength={14}
              />
              <button
                type="button"
                className="action-btn"
                disabled={!joinCode.trim()}
                onClick={() => {
                  const clean = name.trim();
                  if (!clean || clean === 'Live Artist') {
                    setName('');
                    setRole('fan');
                    setNameError('Please enter your display name so the artist can see you in the crowd.');
                    return;
                  }
                  onJoinRoom(joinCode, clean, 'fan');
                }}
              >
                <Link2 size={14} />
                <span>Join Crowd</span>
              </button>
            </div>
          ) : (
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
                    <em>{roomState.selfRole === 'host' ? 'ARTIST (You)' : 'AUDIENCE (You)'}</em>
                  </span>
                  {roomState.peers.map((p) => (
                    <span key={p.id} className="room-peer-chip">
                      <i style={{ background: p.color }} />
                      <strong>{p.name}</strong>
                      <em>{p.role === 'host' ? 'ARTIST' : 'FAN'}</em>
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
