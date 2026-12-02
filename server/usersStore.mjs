import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = resolve(__dirname, '..');
const publicUsersPath = join(rootDir, 'public', 'users.json');
const distDir = join(rootDir, 'dist');
const distUsersPath = join(distDir, 'users.json');

// Serialize concurrent writes so two simultaneous signups cannot clobber each other
let writeChain = Promise.resolve();

export async function readUsersFile() {
  try {
    if (!existsSync(publicUsersPath)) {
      return [];
    }
    const raw = await readFile(publicUsersPath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function writeUsersFile(users) {
  const payload = `${JSON.stringify(users, null, 2)}\n`;
  await mkdir(dirname(publicUsersPath), { recursive: true });
  await writeFile(publicUsersPath, payload, 'utf-8');
  if (existsSync(distDir)) {
    await writeFile(distUsersPath, payload, 'utf-8');
  }
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 32 * 1024) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        rejectBody(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolveBody(text ? JSON.parse(text) : {});
      } catch {
        rejectBody(new Error('Invalid JSON body'));
      }
    });
    req.on('error', rejectBody);
  });
}

/**
 * Handles `/api/users` and `/api/users/signup` for both Vite dev server and Node production server.
 * Returns true if the request was handled.
 */
export async function handleUsersApi(req, res) {
  const urlPath = new URL(req.url || '/', 'http://localhost').pathname;

  if (urlPath === '/api/users' && req.method === 'GET') {
    const users = await readUsersFile();
    sendJson(res, 200, users);
    return true;
  }

  if (urlPath === '/api/users/signup' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim().slice(0, 24);
      const favArtist = String(body.favArtist || '').trim().slice(0, 48);

      if (!username || !favArtist) {
        sendJson(res, 400, {
          ok: false,
          error: 'Please enter both a username and your favorite artist.',
        });
        return true;
      }

      const result = await (writeChain = writeChain.then(async () => {
        const users = await readUsersFile();
        const exists = users.some(
          (u) => String(u.username || '').trim().toLowerCase() === username.toLowerCase(),
        );
        if (exists) {
          return { conflict: true };
        }

        const newUser = {
          id: `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          username,
          favArtist,
          createdAt: new Date().toISOString(),
        };
        const updated = [...users, newUser];
        await writeUsersFile(updated);
        return { conflict: false, user: newUser, users: updated };
      }));

      if (result.conflict) {
        sendJson(res, 409, {
          ok: false,
          error: 'That username is already registered. Switch to Sign In!',
        });
        return true;
      }

      sendJson(res, 201, { ok: true, user: result.user, users: result.users });
      return true;
    } catch (err) {
      sendJson(res, 400, {
        ok: false,
        error: err instanceof Error ? err.message : 'Signup failed',
      });
      return true;
    }
  }

  return false;
}
