import { WebSocket, WebSocketServer } from 'ws';

/**
 * Lightweight WebSocket room relay + WebRTC signaling server.
 * Mounted at `/ws` on both Vite dev server (`configureServer`) and `server/index.mjs`.
 */
export function attachRoomSignaling(httpServer, options = {}) {
  const wsPath = options.path || '/ws';
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
  });

  /** @type {Map<string, Set<WebSocket & { peerId?: string; roomCode?: string; role?: string; isAlive?: boolean }>>} */
  const rooms = new Map();
  /** @type {Map<string, Array<Record<string, unknown>>>} */
  const roomChatHistory = new Map();

  const removeFromRoom = (ws) => {
    const code = ws.roomCode;
    if (!code) return;
    const set = rooms.get(code);
    if (set) {
      set.delete(ws);
      if (ws.peerId) {
        const byeFrame = JSON.stringify({
          kind: 'relay',
          packet: { kind: 'bye', peerId: ws.peerId },
        });
        for (const client of set) {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(byeFrame);
          }
        }
      }
      if (set.size === 0) {
        rooms.delete(code);
        roomChatHistory.delete(code);
      }
    }
    ws.roomCode = undefined;
  };

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname !== wsPath) return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.kind === 'join') {
        const cleanCode = String(msg.roomCode || '')
          .trim()
          .toUpperCase()
          .slice(0, 24);
        if (!cleanCode) return;

        const alreadyJoinedThisRoom = ws.roomCode === cleanCode;
        if (!alreadyJoinedThisRoom) {
          removeFromRoom(ws);
        }
        ws.roomCode = cleanCode;
        ws.peerId = String(msg.peerId || '').slice(0, 48);
        ws.role = msg.role === 'host' ? 'host' : 'fan';

        let set = rooms.get(cleanCode);
        if (!set) {
          set = new Set();
          rooms.set(cleanCode, set);
        }
        set.add(ws);

        ws.send(
          JSON.stringify({
            kind: 'joined',
            roomCode: cleanCode,
            peerCount: set.size,
          }),
        );

        if (!alreadyJoinedThisRoom) {
          const history = roomChatHistory.get(cleanCode);
          if (history && history.length > 0) {
            for (const chatPacket of history) {
              ws.send(JSON.stringify({ kind: 'relay', packet: chatPacket }));
            }
          }
        }
        return;
      }

      if (msg.kind === 'leave') {
        removeFromRoom(ws);
        return;
      }

      const code = ws.roomCode;
      if (!code) return;
      const set = rooms.get(code);
      if (!set) return;

      if (msg.kind === 'signal' && msg.targetId) {
        const targetId = String(msg.targetId);
        const forwarded = JSON.stringify({
          kind: 'signal',
          senderId: ws.peerId || msg.senderId,
          targetId,
          signal: msg.signal,
        });
        for (const client of set) {
          if (
            client !== ws &&
            client.readyState === WebSocket.OPEN &&
            client.peerId === targetId
          ) {
            client.send(forwarded);
            break;
          }
        }
        return;
      }

      if (msg.kind === 'relay' && msg.packet) {
        if (msg.packet.kind === 'chat') {
          let history = roomChatHistory.get(code);
          if (!history) {
            history = [];
            roomChatHistory.set(code, history);
          }
          history.push(msg.packet);
          if (history.length > 25) {
            history.shift();
          }
        }
        const payload = JSON.stringify({
          kind: 'relay',
          packet: msg.packet,
        });
        for (const client of set) {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(payload);
          }
        }
      }
    });

    ws.on('close', () => {
      removeFromRoom(ws);
    });
  });

  const keepAliveTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        removeFromRoom(client);
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, 25000);
  keepAliveTimer.unref?.();

  httpServer.on('close', () => {
    clearInterval(keepAliveTimer);
    wss.close();
  });

  wss.on('close', () => {
    clearInterval(keepAliveTimer);
  });

  return {
    wss,
    getStats: () => ({
      rooms: rooms.size,
      clients: wss.clients.size,
    }),
  };
}
