import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Music2, Sparkles, UserCheck, UserPlus } from 'lucide-react';
import {
  loadUsersJson,
  loginWithUsersJson,
  signupWithUsersJson,
  type FrontRowUser,
} from '../auth/userStore';

interface AuthGateModalProps {
  onAuthenticated: (user: FrontRowUser) => void;
  inviteRoomCode?: string | null;
}

export function AuthGateModal({ onAuthenticated, inviteRoomCode }: AuthGateModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [users, setUsers] = useState<FrontRowUser[]>([]);
  const [username, setUsername] = useState('');
  const [favArtist, setFavArtist] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadUsersJson().then((list) => {
      if (cancelled) return;
      setUsers(list);
      if (list.length > 0) {
        setMode('login');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        const res = await signupWithUsersJson(username, favArtist);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setUsers(res.users);
        onAuthenticated(res.user);
      } else {
        const res = await loginWithUsersJson(username, favArtist);
        setUsers(res.users);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onAuthenticated(res.user);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="onboarding-overlay auth-gate-overlay">
      <form className="onboarding-card auth-gate-card" onSubmit={(e) => void handleSubmit(e)}>
        <div className="onboarding-badge">
          <Sparkles size={14} />
          <span>
            {inviteRoomCode
              ? `BACKSTAGE PASS · ROOM ${inviteRoomCode}`
              : 'FRONTROW BACKSTAGE PASS'}
          </span>
        </div>

        <h1>
          {mode === 'signup' ? 'Claim your stage pass.' : 'Unlock the stage door.'}
          <span className="onboarding-h1-shine">
            {mode === 'signup'
              ? 'Use your favorite artist as your secret password.'
              : 'Enter your username & favorite artist to enter.'}
          </span>
        </h1>

        <div className="auth-mode-tabs" role="tablist" aria-label="Account Mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-mode-tab ${mode === 'login' ? 'is-active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            <UserCheck size={14} />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`auth-mode-tab ${mode === 'signup' ? 'is-active' : ''}`}
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
          >
            <UserPlus size={14} />
            <span>Sign Up</span>
          </button>
        </div>

        <div className="setup-form-grid auth-form-grid">
          <div className="setup-field">
            <label className="setup-label" htmlFor="auth-username">
              Username / Stage Handle
            </label>
            <input
              id="auth-username"
              type="text"
              className="studio-text-input setup-name-input"
              value={username}
              maxLength={24}
              autoFocus
              required
              placeholder="e.g. neon_kai or dj_nova"
              onChange={(e) => {
                setUsername(e.target.value);
                setError(null);
              }}
            />
          </div>

          <div className="auth-secret-box">
            <div className="auth-secret-head">
              <span className="setup-label" style={{ margin: 0 }}>
                <Music2 size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                Favorite Artist (Your Password)
              </span>
              <button
                type="button"
                className="ghost-mini-btn"
                onClick={() => setShowPass((v) => !v)}
                title={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff size={12} /> : <Eye size={12} />}
                <span>{showPass ? 'Hide' : 'Reveal'}</span>
              </button>
            </div>

            <div className="setup-field">
              <input
                id="auth-fav-artist"
                type={showPass ? 'text' : 'password'}
                className="studio-text-input"
                value={favArtist}
                maxLength={48}
                required
                placeholder="Who is your favorite artist? (e.g. Daft Punk)"
                onChange={(e) => {
                  setFavArtist(e.target.value);
                  setError(null);
                }}
              />
            </div>
          </div>
        </div>

        {error && <div className="error-hint center" style={{ marginTop: 10 }}>{error}</div>}

        <div className="onboarding-actions" style={{ marginTop: 16 }}>
          <button type="submit" className="hero-btn primary" disabled={busy}>
            {mode === 'signup' ? <UserPlus size={18} /> : <UserCheck size={18} />}
            <span>
              {busy
                ? 'Checking Guestlist...'
                : mode === 'signup'
                  ? 'Save Pass & Enter Stage'
                  : 'Verify Pass & Enter'}
            </span>
          </button>
        </div>

        <div className="onboarding-tip">
          <KeyRound size={14} />
          <span>
            {users.length > 0
              ? `${users.length} backstage ${users.length === 1 ? 'pass' : 'passes'} stored in users.json`
              : 'Your pass is saved directly to users.json'}
          </span>
        </div>
      </form>
    </div>
  );
}
