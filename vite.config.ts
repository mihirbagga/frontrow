import { defineConfig, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { attachRoomSignaling } from './server/signaling.mjs';
import { handleUsersApi } from './server/usersStore.mjs';

function wiberSignalingPlugin() {
  return {
    name: 'wiber-live-room-signaling',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/landing' || req.url === '/landing/') {
          req.url = '/landing.html';
        }
        if (req.url && req.url.startsWith('/api/users')) {
          void handleUsersApi(req, res).then((handled) => {
            if (!handled) next();
          });
          return;
        }
        next();
      });
      if (server.httpServer) {
        attachRoomSignaling(server.httpServer, { path: '/ws' });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), wiberSignalingPlugin()],
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        // Split big, rarely-changing libraries into their own long-cacheable chunks
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/three/')) return 'three';
          if (id.includes('@mediapipe')) return 'mediapipe';
          if (id.includes('/react') || id.includes('/scheduler/')) return 'react';
          if (id.includes('lucide-react')) return 'icons';
          return 'vendor';
        },
      },
    },
  },
});
