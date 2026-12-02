import type {
  AudioFrame,
  DeckSyncCommand,
  FanReactionType,
  LightThemeId,
  RoomEmoteType,
  RoomJoinDetails,
  RoomPeer,
  RoomRole,
  RoomShowDetails,
  RoomSignalStatus,
  RoomState,
  StageFxType,
  StageSetupId,
  VenueId,
} from '../types/wiber';

export interface StageSyncPayload {
  venue: VenueId;
  setup: StageSetupId;
  lightTheme: LightThemeId;
  artistName: string;
  visualsMode: 'visuals' | 'logo';
  stageLogo?: string | null;
  showDetails?: RoomShowDetails | null;
}

export type RoomWirePacket =
  | { kind: 'hello'; peer: Omit<RoomPeer, 'lastSeenMs' | 'transport'> }
  | { kind: 'bye'; peerId: string }
  | { kind: 'stageState'; senderId: string; payload: StageSyncPayload }
  | { kind: 'audioFrame'; senderId: string; frame: AudioFrame }
  | { kind: 'deckCmd'; senderId: string; cmd: DeckSyncCommand }
  | { kind: 'stageFx'; senderId: string; fx: StageFxType }
  | { kind: 'banner'; senderId: string; text: string | null }
  | { kind: 'cheer'; senderId: string; name: string; action?: FanReactionType }
  | { kind: 'emote'; senderId: string; name: string; emote: RoomEmoteType }
  | { kind: 'chat'; senderId: string; user: string; color: string; text: string };

export interface LiveRoomCallbacks {
  onStateChange: (state: RoomState) => void;
  onStageState: (payload: StageSyncPayload) => void;
  onAudioFrame: (frame: AudioFrame) => void;
  onRemoteAudioStream?: (stream: MediaStream | null) => void;
  onDeckCommand: (cmd: DeckSyncCommand, senderId: string) => void;
  onStageFx: (fx: StageFxType, senderId: string) => void;
  onFanCheer: (senderId: string, name: string, action: FanReactionType) => void;
  onEmote: (senderId: string, name: string, emote: RoomEmoteType) => void;
  onChat: (user: string, color: string, text: string) => void;
}

type RtcSignalPayload =
  | { type: 'offer'; sdp: RTCSessionDescriptionInit }
  | { type: 'answer'; sdp: RTCSessionDescriptionInit }
  | { type: 'candidate'; candidate: RTCIceCandidateInit };

interface AutoRtcEntry {
  pc: RTCPeerConnection;
  audioSender: RTCRtpSender | null;
  pendingCandidates: RTCIceCandidateInit[];
  connected: boolean;
}

interface P2PPeerLink {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  connected: boolean;
}

const PEER_COLORS = ['#00f0ff', '#ff2e93', '#fbbf24', '#34d399', '#a78bfa', '#38bdf8'];
const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'FRONTROW-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function resolveSignalUrl(): string | null {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return null;
  const configured = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_SIGNAL_URL;
  if (configured && configured.trim()) {
    const raw = configured.trim();
    if (raw.startsWith('http://')) return `ws://${raw.slice(7)}`;
    if (raw.startsWith('https://')) return `wss://${raw.slice(8)}`;
    return raw;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function encodeSignal(obj: unknown): string {
  const json = JSON.stringify(obj);
  return btoa(unescape(encodeURIComponent(json)));
}

function decodeSignal<T>(token: string): T {
  const trimmed = token.trim();
  const json = decodeURIComponent(escape(atob(trimmed)));
  return JSON.parse(json) as T;
}

/**
 * Multi-transport Live Room coordinator:
 * - Cross-device WebSocket `/ws` (or `VITE_SIGNAL_URL`) room relay + automatic WebRTC Audio streaming
 * - Instant zero-config same-browser multi-tab fallback via BroadcastChannel
 * - Manual WebRTC DataChannel Offer/Answer fallback when no WebSocket server is reachable
 */
export class LiveRoomManager {
  public readonly selfId = makeId('USR');
  private selfColor = PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];
  private selfName = 'Live Artist';
  private selfRole: RoomRole = 'host';
  private selfBanner: string | null = null;
  private selfVibeTag: string | null = null;
  private showDetails: RoomShowDetails | null = null;
  private roomCode: string | null = null;

  private ws: WebSocket | null = null;
  private signalStatus: RoomSignalStatus = 'offline';
  private wsReconnectTimer: number | null = null;

  private localAudioStream: MediaStream | null = null;
  private remoteAudioStream: MediaStream | null = null;
  private autoRtcPeers = new Map<string, AutoRtcEntry>();

  private channel: BroadcastChannel | null = null;
  private peers = new Map<string, RoomPeer>();
  private p2pLinks: P2PPeerLink[] = [];
  private pendingHostPc: RTCPeerConnection | null = null;
  private heartbeatTimer: number | null = null;
  private pruneTimer: number | null = null;

  constructor(private callbacks: LiveRoomCallbacks) {}

  public getState(): RoomState {
    const autoConnected = Array.from(this.autoRtcPeers.values()).filter((p) => p.connected).length;
    const manualConnected = this.p2pLinks.filter((l) => l.connected).length;
    const audioStreamActive =
      this.selfRole === 'host'
        ? Boolean(this.localAudioStream && this.localAudioStream.getAudioTracks().length > 0)
        : Boolean(this.remoteAudioStream && this.remoteAudioStream.getAudioTracks().length > 0);

    return {
      connected: this.roomCode !== null,
      roomCode: this.roomCode,
      selfId: this.selfId,
      selfName: this.selfName,
      selfRole: this.selfRole,
      selfBanner: this.selfBanner,
      selfVibeTag: this.selfVibeTag,
      showDetails: this.showDetails,
      peers: Array.from(this.peers.values()),
      p2pConnectedCount: autoConnected + manualConnected,
      signalStatus: this.signalStatus,
      audioStreamActive,
    };
  }

  public setLocalAudioStream(stream: MediaStream | null): void {
    this.localAudioStream = stream;
    const track = stream?.getAudioTracks()[0] ?? null;
    if (track) {
      this.autoRtcPeers.forEach((entry) => {
        if (entry.audioSender) {
          void entry.audioSender.replaceTrack(track).catch(() => {});
        } else if (stream) {
          entry.audioSender = entry.pc.addTrack(track, stream);
        }
      });
    }
    this.emitState();
  }

  public joinRoom(
    code: string,
    name: string,
    role: RoomRole,
    options?: {
      showDetails?: RoomShowDetails | null;
      joinDetails?: RoomJoinDetails | null;
    },
  ): void {
    const cleanCode = code.trim().toUpperCase() || generateRoomCode();
    this.leaveRoom(false);

    this.roomCode = cleanCode;
    this.selfName = name.trim() || (role === 'fan' ? 'Audience Fan' : 'Live Artist');
    this.selfRole = role;
    this.showDetails = options?.showDetails ?? null;
    this.selfVibeTag = options?.joinDetails?.vibeTag?.trim().slice(0, 28) || null;
    if (options?.joinDetails?.color) {
      this.selfColor = options.joinDetails.color;
    }
    const initBanner = options?.joinDetails?.initialBanner?.trim().slice(0, 22) || null;
    this.selfBanner = role === 'fan' ? initBanner : null;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`frontrow-room:${cleanCode}`);
      this.channel.onmessage = (event) => {
        this.handlePacket(event.data as RoomWirePacket, 'local');
      };
    }

    this.connectWebSocket(cleanCode);
    this.broadcastHello();

    this.heartbeatTimer = window.setInterval(() => {
      this.broadcastHello();
    }, 2000);
    this.pruneTimer = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      this.peers.forEach((p, id) => {
        const timeoutMs = p.transport === 'ws' ? 30_000 : 18_000;
        if (now - p.lastSeenMs > timeoutMs) {
          this.peers.delete(id);
          this.closeAutoRtcPeer(id);
          changed = true;
        }
      });
      if (changed) this.emitState();
    }, 2500);

    this.emitState();
  }

  public pulseHeartbeat(): void {
    if (this.roomCode) {
      this.broadcastHello();
    }
  }

  public leaveRoom(emit = true): void {
    if (this.roomCode) {
      this.send({ kind: 'bye', peerId: this.selfId });
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ kind: 'leave', roomCode: this.roomCode }));
        } catch {
          // ignore
        }
      }
    }

    if (this.wsReconnectTimer !== null) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.signalStatus = 'offline';

    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.pruneTimer !== null) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }

    this.autoRtcPeers.forEach((_, id) => this.closeAutoRtcPeer(id));
    this.autoRtcPeers.clear();
    if (this.remoteAudioStream) {
      this.remoteAudioStream = null;
      this.callbacks.onRemoteAudioStream?.(null);
    }

    this.p2pLinks.forEach((l) => {
      try {
        l.dc?.close();
        l.pc.close();
      } catch {
        // ignore
      }
    });
    this.p2pLinks = [];
    if (this.pendingHostPc) {
      try {
        this.pendingHostPc.close();
      } catch {
        // ignore
      }
      this.pendingHostPc = null;
    }
    this.peers.clear();
    this.roomCode = null;
    this.selfBanner = null;
    this.selfVibeTag = null;
    this.showDetails = null;
    if (emit) this.emitState();
  }

  public updateIdentity(name: string, role: RoomRole): void {
    const prevRole = this.selfRole;
    this.selfName = name.trim() || this.selfName;
    this.selfRole = role;
    if (prevRole !== role) {
      this.autoRtcPeers.forEach((_, id) => this.closeAutoRtcPeer(id));
      this.autoRtcPeers.clear();
      if (role === 'host' && this.remoteAudioStream) {
        this.remoteAudioStream = null;
        this.callbacks.onRemoteAudioStream?.(null);
      }
    }
    if (this.roomCode) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            kind: 'join',
            roomCode: this.roomCode,
            peerId: this.selfId,
            role: this.selfRole,
          }),
        );
      }
      this.broadcastHello();
    }
    this.emitState();
  }

  public getInviteUrl(): string {
    if (!this.roomCode || typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.searchParams.set('room', this.roomCode);
    url.searchParams.delete('role');
    return url.toString();
  }

  public sendStageState(payload: StageSyncPayload): void {
    if (!this.roomCode) return;
    const safeLogo =
      payload.stageLogo && payload.stageLogo.length <= 120_000 ? payload.stageLogo : null;
    this.send({
      kind: 'stageState',
      senderId: this.selfId,
      payload: {
        ...payload,
        stageLogo: safeLogo,
      },
    });
  }

  public sendAudioFrame(frame: AudioFrame): void {
    if (!this.roomCode || this.selfRole !== 'host') return;
    this.send({ kind: 'audioFrame', senderId: this.selfId, frame });
  }

  public sendBanner(text: string | null): void {
    const clean = text && text.trim() ? text.trim().slice(0, 22) : null;
    this.selfBanner = clean;
    if (this.roomCode) {
      this.send({ kind: 'banner', senderId: this.selfId, text: clean });
    }
    this.emitState();
  }

  public sendFanCheer(action: FanReactionType = 'cheer'): void {
    if (!this.roomCode) return;
    this.send({ kind: 'cheer', senderId: this.selfId, name: this.selfName, action });
  }

  public sendDeckCommand(cmd: DeckSyncCommand): void {
    if (!this.roomCode) return;
    this.send({ kind: 'deckCmd', senderId: this.selfId, cmd });
  }

  public sendStageFx(fx: StageFxType): void {
    if (!this.roomCode) return;
    this.send({ kind: 'stageFx', senderId: this.selfId, fx });
  }

  public sendEmote(emote: RoomEmoteType): void {
    if (!this.roomCode) return;
    this.send({
      kind: 'emote',
      senderId: this.selfId,
      name: this.selfName,
      emote,
    });
  }

  public sendChat(text: string, displayName?: string): void {
    if (!this.roomCode || !text.trim()) return;
    this.send({
      kind: 'chat',
      senderId: this.selfId,
      user: displayName?.trim() || this.selfName,
      color: this.selfColor,
      text: text.trim(),
    });
  }

  // ---------- WebSocket Room Signaling & Automatic WebRTC Audio ----------

  private connectWebSocket(code: string): void {
    const url = resolveSignalUrl();
    if (!url) return;

    this.signalStatus = 'connecting';
    this.emitState();

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws || this.roomCode !== code) {
          ws.close();
          return;
        }
        this.signalStatus = 'live';
        ws.send(
          JSON.stringify({
            kind: 'join',
            roomCode: code,
            peerId: this.selfId,
            role: this.selfRole,
          }),
        );
        this.broadcastHello();
        this.emitState();
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        if (msg.kind === 'relay' && msg.packet) {
          this.handlePacket(msg.packet as RoomWirePacket, 'ws');
        } else if (
          msg.kind === 'signal' &&
          typeof msg.senderId === 'string' &&
          msg.signal
        ) {
          void this.handleAutoSignal(msg.senderId, msg.signal as RtcSignalPayload);
        }
      };

      ws.onerror = () => {
        // handled cleanly on close
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
          this.signalStatus = 'offline';
          this.emitState();
          if (this.roomCode === code && this.wsReconnectTimer === null) {
            this.wsReconnectTimer = window.setTimeout(() => {
              this.wsReconnectTimer = null;
              if (this.roomCode === code) {
                this.connectWebSocket(code);
              }
            }, 3000);
          }
        }
      };
    } catch {
      this.signalStatus = 'offline';
      this.emitState();
    }
  }

  private sendSignal(targetId: string, signal: RtcSignalPayload): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.roomCode) return;
    this.ws.send(
      JSON.stringify({
        kind: 'signal',
        roomCode: this.roomCode,
        senderId: this.selfId,
        targetId,
        signal,
      }),
    );
  }

  private async startHostWebRtcForFan(fanId: string): Promise<void> {
    if (this.selfRole !== 'host' || typeof RTCPeerConnection === 'undefined') return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    this.closeAutoRtcPeer(fanId);
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const entry: AutoRtcEntry = {
      pc,
      audioSender: null,
      pendingCandidates: [],
      connected: false,
    };
    this.autoRtcPeers.set(fanId, entry);

    const track = this.localAudioStream?.getAudioTracks()[0] ?? null;
    if (track && this.localAudioStream) {
      entry.audioSender = pc.addTrack(track, this.localAudioStream);
    } else {
      const transceiver = pc.addTransceiver('audio', { direction: 'sendonly' });
      entry.audioSender = transceiver.sender;
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(fanId, { type: 'candidate', candidate: ev.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      entry.connected = state === 'connected';
      if (state === 'failed' || state === 'closed') {
        this.closeAutoRtcPeer(fanId);
      }
      this.emitState();
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        this.sendSignal(fanId, { type: 'offer', sdp: pc.localDescription });
      }
    } catch {
      this.closeAutoRtcPeer(fanId);
    }
  }

  private async handleAutoSignal(senderId: string, signal: RtcSignalPayload): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined') return;

    if (signal.type === 'offer') {
      this.closeAutoRtcPeer(senderId);
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const entry: AutoRtcEntry = {
        pc,
        audioSender: null,
        pendingCandidates: [],
        connected: false,
      };
      this.autoRtcPeers.set(senderId, entry);

      pc.ontrack = (ev) => {
        const stream = ev.streams?.[0] ?? new MediaStream([ev.track]);
        this.remoteAudioStream = stream;
        this.callbacks.onRemoteAudioStream?.(stream);
        this.emitState();
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.sendSignal(senderId, { type: 'candidate', candidate: ev.candidate.toJSON() });
        }
      };

      pc.onconnectionstatechange = () => {
        entry.connected = pc.connectionState === 'connected';
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          this.closeAutoRtcPeer(senderId);
        }
        this.emitState();
      };

      try {
        await pc.setRemoteDescription(signal.sdp);
        for (const c of entry.pendingCandidates) {
          await pc.addIceCandidate(c).catch(() => {});
        }
        entry.pendingCandidates = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          this.sendSignal(senderId, { type: 'answer', sdp: pc.localDescription });
        }
      } catch {
        this.closeAutoRtcPeer(senderId);
      }
      return;
    }

    const entry = this.autoRtcPeers.get(senderId);
    if (!entry) return;

    if (signal.type === 'answer') {
      try {
        await entry.pc.setRemoteDescription(signal.sdp);
        for (const c of entry.pendingCandidates) {
          await entry.pc.addIceCandidate(c).catch(() => {});
        }
        entry.pendingCandidates = [];
      } catch {
        // ignore stale answer
      }
      return;
    }

    if (signal.type === 'candidate' && signal.candidate) {
      if (entry.pc.remoteDescription) {
        await entry.pc.addIceCandidate(signal.candidate).catch(() => {});
      } else {
        entry.pendingCandidates.push(signal.candidate);
      }
    }
  }

  private closeAutoRtcPeer(peerId: string): void {
    const entry = this.autoRtcPeers.get(peerId);
    if (!entry) return;
    this.autoRtcPeers.delete(peerId);
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
  }

  // ---------- Manual Serverless WebRTC Fallback ----------

  public async createWebRtcOffer(): Promise<string> {
    if (!this.roomCode) {
      this.joinRoom(generateRoomCode(), this.selfName, this.selfRole);
    }
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const track = this.localAudioStream?.getAudioTracks()[0] ?? null;
    if (track && this.localAudioStream && this.selfRole === 'host') {
      pc.addTrack(track, this.localAudioStream);
    }
    const dc = pc.createDataChannel('frontrow-sync', { ordered: true });
    const link: P2PPeerLink = { pc, dc, connected: false };
    this.wireDataChannel(dc, link);
    this.p2pLinks.push(link);
    this.pendingHostPc = pc;

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitForIceComplete(pc);

    return encodeSignal({
      roomCode: this.roomCode,
      sdp: pc.localDescription,
    });
  }

  public async acceptOfferAndCreateAnswer(offerToken: string): Promise<string> {
    const decoded = decodeSignal<{ roomCode?: string; sdp: RTCSessionDescriptionInit }>(offerToken);
    if (decoded.roomCode && decoded.roomCode !== this.roomCode) {
      this.joinRoom(decoded.roomCode, this.selfName, 'fan');
    }

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const link: P2PPeerLink = { pc, dc: null, connected: false };
    this.p2pLinks.push(link);

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0] ?? new MediaStream([ev.track]);
      this.remoteAudioStream = stream;
      this.callbacks.onRemoteAudioStream?.(stream);
      this.emitState();
    };

    pc.ondatachannel = (ev) => {
      link.dc = ev.channel;
      this.wireDataChannel(ev.channel, link);
    };

    await pc.setRemoteDescription(decoded.sdp);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitForIceComplete(pc);

    return encodeSignal({ sdp: pc.localDescription });
  }

  public async acceptWebRtcAnswer(answerToken: string): Promise<void> {
    if (!this.pendingHostPc) {
      throw new Error('Create a P2P Offer first before pasting an Answer.');
    }
    const decoded = decodeSignal<{ sdp: RTCSessionDescriptionInit }>(answerToken);
    await this.pendingHostPc.setRemoteDescription(decoded.sdp);
    this.pendingHostPc = null;
  }

  private waitForIceComplete(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => resolve(), 2500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      };
    });
  }

  private wireDataChannel(dc: RTCDataChannel, link: P2PPeerLink): void {
    dc.onopen = () => {
      link.connected = true;
      this.broadcastHello();
      this.emitState();
    };
    dc.onclose = () => {
      link.connected = false;
      this.emitState();
    };
    dc.onmessage = (ev) => {
      try {
        const packet = JSON.parse(String(ev.data)) as RoomWirePacket;
        this.handlePacket(packet, 'webrtc');
      } catch {
        // ignore malformed packets
      }
    };
  }

  private broadcastHello(): void {
    this.send({
      kind: 'hello',
      peer: {
        id: this.selfId,
        name: this.selfName,
        role: this.selfRole,
        color: this.selfColor,
        bannerText: this.selfBanner,
        vibeTag: this.selfVibeTag,
      },
    });
  }

  private send(packet: RoomWirePacket): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.roomCode) {
      try {
        this.ws.send(
          JSON.stringify({
            kind: 'relay',
            roomCode: this.roomCode,
            packet,
          }),
        );
      } catch {
        // fall through on error
      }
    } else {
      try {
        this.channel?.postMessage(packet);
      } catch {
        // ignore closed channel
      }
    }

    const serialized = JSON.stringify(packet);
    for (const link of this.p2pLinks) {
      if (link.dc && link.dc.readyState === 'open') {
        try {
          link.dc.send(serialized);
        } catch {
          // ignore closed socket
        }
      }
    }
  }

  private handlePacket(packet: RoomWirePacket, transport: 'local' | 'ws' | 'webrtc'): void {
    if (!packet || typeof packet !== 'object') return;
    if ('senderId' in packet && packet.senderId === this.selfId) return;

    if ('senderId' in packet) {
      const activePeer = this.peers.get(packet.senderId);
      if (activePeer) {
        activePeer.lastSeenMs = Date.now();
      }
    }

    switch (packet.kind) {
      case 'hello': {
        if (packet.peer.id === this.selfId) return;
        const prev = this.peers.get(packet.peer.id);
        const nextPeer: RoomPeer = {
          ...packet.peer,
          lastSeenMs: Date.now(),
          transport,
        };
        this.peers.set(packet.peer.id, nextPeer);
        if (!prev) {
          this.broadcastHello();
        }
        if (
          this.selfRole === 'host' &&
          packet.peer.role === 'fan' &&
          this.signalStatus === 'live' &&
          !this.autoRtcPeers.has(packet.peer.id)
        ) {
          void this.startHostWebRtcForFan(packet.peer.id);
        }
        const identityChanged =
          !prev ||
          prev.name !== nextPeer.name ||
          prev.role !== nextPeer.role ||
          prev.color !== nextPeer.color ||
          (prev.bannerText ?? null) !== (nextPeer.bannerText ?? null) ||
          (prev.vibeTag ?? null) !== (nextPeer.vibeTag ?? null) ||
          prev.transport !== nextPeer.transport;
        if (identityChanged) {
          this.emitState();
        }
        break;
      }
      case 'bye': {
        const peer = this.peers.get(packet.peerId);
        this.closeAutoRtcPeer(packet.peerId);
        if (peer?.role === 'host' && this.remoteAudioStream) {
          this.remoteAudioStream = null;
          this.callbacks.onRemoteAudioStream?.(null);
        }
        if (this.peers.delete(packet.peerId)) {
          this.emitState();
        }
        break;
      }
      case 'stageState':
        if (packet.payload.showDetails !== undefined) {
          this.showDetails = packet.payload.showDetails;
          this.emitState();
        }
        this.callbacks.onStageState(packet.payload);
        break;
      case 'audioFrame':
        this.callbacks.onAudioFrame(packet.frame);
        break;
      case 'deckCmd':
        this.callbacks.onDeckCommand(packet.cmd, packet.senderId);
        break;
      case 'stageFx':
        this.callbacks.onStageFx(packet.fx, packet.senderId);
        break;
      case 'banner': {
        const peer = this.peers.get(packet.senderId);
        if (peer) {
          peer.bannerText = packet.text;
          this.emitState();
        }
        break;
      }
      case 'cheer':
        this.callbacks.onFanCheer(packet.senderId, packet.name, packet.action ?? 'cheer');
        break;
      case 'emote':
        this.callbacks.onEmote(packet.senderId, packet.name, packet.emote);
        break;
      case 'chat':
        this.callbacks.onChat(packet.user, packet.color, packet.text);
        break;
    }
  }

  private emitState(): void {
    this.callbacks.onStateChange(this.getState());
  }

  public dispose(): void {
    this.leaveRoom(true);
  }
}
