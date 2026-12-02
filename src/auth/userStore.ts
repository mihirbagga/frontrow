export interface FrontRowUser {
  id: string;
  username: string;
  favArtist: string;
  createdAt: string;
}

const ACTIVE_USER_KEY = 'frontrow_active_user_v1';
const FALLBACK_USERS_KEY = 'frontrow_users_fallback_v1';

const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');

function readFallbackUsers(): FrontRowUser[] {
  try {
    const raw = localStorage.getItem(FALLBACK_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FrontRowUser[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackUsers(users: FrontRowUser[]): void {
  try {
    localStorage.setItem(FALLBACK_USERS_KEY, JSON.stringify(users));
  } catch {
    // ignore storage errors
  }
}

/**
 * Loads the frontend users.json list (bypassing browser cache) and falls back
 * to local storage only if no file endpoint is reachable.
 */
export async function loadUsersJson(): Promise<FrontRowUser[]> {
  try {
    const res = await fetch(`/users.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as unknown;
      if (Array.isArray(data)) {
        return data as FrontRowUser[];
      }
    }
  } catch {
    // fall through to /api/users or local fallback
  }

  try {
    const res = await fetch('/api/users', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as unknown;
      if (Array.isArray(data)) return data as FrontRowUser[];
    }
  } catch {
    // ignore
  }

  return readFallbackUsers();
}

export async function loginWithUsersJson(
  username: string,
  favArtist: string,
): Promise<{ ok: true; user: FrontRowUser; users: FrontRowUser[] } | { ok: false; error: string; users: FrontRowUser[] }> {
  const cleanUser = norm(username);
  const cleanArtist = norm(favArtist);

  const users = await loadUsersJson();

  if (!cleanUser || !cleanArtist) {
    return {
      ok: false,
      error: 'Enter both your username and your favorite artist password.',
      users,
    };
  }

  const found = users.find((u) => norm(u.username) === cleanUser);
  if (!found) {
    return {
      ok: false,
      error: `No pass found for "${username.trim()}". Switch to Sign Up to create one!`,
      users,
    };
  }

  if (norm(found.favArtist) !== cleanArtist) {
    return {
      ok: false,
      error: 'Favorite artist password did not match.',
      users,
    };
  }

  saveActiveUser(found);
  return { ok: true, user: found, users };
}

export async function signupWithUsersJson(
  username: string,
  favArtist: string,
): Promise<{ ok: true; user: FrontRowUser; users: FrontRowUser[] } | { ok: false; error: string }> {
  const cleanUser = username.trim().slice(0, 24);
  const cleanArtist = favArtist.trim().slice(0, 48);

  if (!cleanUser || !cleanArtist) {
    return {
      ok: false,
      error: 'Please enter your username and favorite artist.',
    };
  }

  try {
    const res = await fetch('/api/users/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: cleanUser,
        favArtist: cleanArtist,
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      user?: FrontRowUser;
      users?: FrontRowUser[];
    };

    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error || 'Could not create your Backstage Pass.' };
    }

    const latestUsers = Array.isArray(data.users) ? data.users : await loadUsersJson();
    saveActiveUser(data.user);
    return { ok: true, user: data.user, users: latestUsers };
  } catch {
    // Static-hosting fallback when no Node/Vite middleware is present
    const existing = await loadUsersJson();
    if (existing.some((u) => norm(u.username) === norm(cleanUser))) {
      return { ok: false, error: 'That username is already registered. Switch to Sign In!' };
    }
    const newUser: FrontRowUser = {
      id: `usr-${Date.now().toString(36)}`,
      username: cleanUser,
      favArtist: cleanArtist,
      createdAt: new Date().toISOString(),
    };
    const nextUsers = [...existing, newUser];
    writeFallbackUsers(nextUsers);
    saveActiveUser(newUser);
    return { ok: true, user: newUser, users: nextUsers };
  }
}

export function loadActiveUser(): FrontRowUser | null {
  try {
    const raw = localStorage.getItem(ACTIVE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FrontRowUser>;
    if (parsed && typeof parsed.username === 'string' && typeof parsed.id === 'string') {
      return parsed as FrontRowUser;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveUser(user: FrontRowUser | null): void {
  try {
    if (user) localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // ignore storage errors
  }
}
