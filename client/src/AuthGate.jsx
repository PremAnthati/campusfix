import { useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { apiRequest } from './api.js';

export default function AuthGate({ Dashboard }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState('');
  const [tryCount, setTryCount] = useState(0);
  const [signedOutMessage, setSignedOutMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/auth/session', { signal: controller.signal })
      .then(data => setUser(data.user))
      .catch(error => {
        if (!controller.signal.aborted && error.status !== 401) setCheckError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [tryCount]);

  useEffect(() => {
    if (!user) return;
    function sessionEnded() {
      setUser(null);
      setSignedOutMessage('Your session ended. Sign in to continue.');
    }
    let activeCheck;
    async function checkSession() {
      if (document.hidden) return;
      activeCheck?.abort();
      activeCheck = new AbortController();
      const { signal } = activeCheck;
      try {
        const { user: current } = await apiRequest('/auth/session', { signal });
        if (!signal.aborted && (current.role !== user.role || current.email !== user.email)) {
          setUser(current);
        }
      } catch (error) {
        if (!signal.aborted && error.status === 401) sessionEnded();
      }
    }
    window.addEventListener('campusfix-session-ended', sessionEnded);
    document.addEventListener('visibilitychange', checkSession);
    const interval = window.setInterval(checkSession, 60_000);
    return () => {
      window.removeEventListener('campusfix-session-ended', sessionEnded);
      document.removeEventListener('visibilitychange', checkSession);
      window.clearInterval(interval);
      activeCheck?.abort();
    };
  }, [user]);

  async function signOut() {
    setSigningOut(true);
    setSignOutError('');
    try {
      await apiRequest('/auth/logout', { method: 'POST', body: {} });
      setUser(null);
      setSignedOutMessage('You signed out.');
    } catch (error) {
      setSignOutError(error.message);
    } finally {
      setSigningOut(false);
    }
  }

  if (user) {
    return <Dashboard key={`${user.email}:${user.role}`} user={user} onSignOut={signOut} signingOut={signingOut} signOutError={signOutError} />;
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-heading">
        <div className="brand"><span className="brand-mark"><Wrench size={21} aria-hidden="true" /></span>CampusFix</div>
        <h1 id="auth-heading">Sign in</h1>
        {checking ? <p role="status">Checking your session…</p> : checkError ? (
          <>
            <p className="notice error" role="alert">{checkError}</p>
            <button type="button" className="button secondary" onClick={() => { setCheckError(''); setChecking(true); setTryCount(previous => previous + 1); }}>Try again</button>
          </>
        ) : (
          <LoginForm message={signedOutMessage} onLogin={account => { setSignOutError(''); setUser(account); }} />
        )}
      </section>
    </main>
  );
}

function LoginForm({ message, onLogin }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function signIn(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const { email, password } = Object.fromEntries(new FormData(form));
    setError('');
    setBusy(true);
    try {
      const { user } = await apiRequest('/auth/login', { method: 'POST', body: { email, password } });
      onLogin(user);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={signIn}>
      {message && <p className="auth-message" role="status">{message}</p>}
      <fieldset disabled={busy}>
        <label>Work email
          <input type="email" name="email" autoComplete="username" required maxLength={254} />
        </label>
        <label>Password
          <input type="password" name="password" autoComplete="current-password" required maxLength={128} />
        </label>
      </fieldset>
      {error && <p className="notice error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}
