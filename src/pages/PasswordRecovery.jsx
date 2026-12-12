import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getRecovery, clearRecovery, supabase } from '../lib/supabase';
import './Login.css';

function Panel({ title, children }) {
  return (
    <div className="login recovery">
      <div className="login-container">
        <div className="login-brand"><h1>{title}</h1></div>
        {children}
        <Link className="auth-link" to="/login" replace>Back to sign in</Link>
      </div>
    </div>
  );
}

export function ForgotPassword() {
  const [status, setStatus] = useState('idle');

  async function requestLink(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email').trim();
    setStatus('sending');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: new URL('/reset-password', window.location.origin).href,
      });
      if (error) throw error;
      setStatus('sent');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <Panel title={status === 'sent' ? 'Check your email' : 'Forgot password?'}>
      {status === 'sent' ? (
        <p role="status">If that email belongs to a portfolio account, you’ll receive a link to set a new password. Check your spam folder too.</p>
      ) : (
        <form className="login-form" onSubmit={requestLink}>
          <p>Enter your portfolio email to get a password reset link.</p>
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          {status === 'failed' && <p role="alert">We couldn’t request a link. Wait a minute and try again.</p>}
          <button className="login-btn" disabled={status === 'sending'}>
            {status === 'sending' ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
      )}
    </Panel>
  );
}

export function ResetPassword() {
  const [auth, setAuth] = useState(undefined);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    Promise.resolve(getRecovery()).then(client => {
      if (active) setAuth(client);
    });
    return () => { active = false; };
  }, []);

  async function update(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = form.get('password');
    if (password !== form.get('confirmation')) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const { error } = await auth.updateUser({ password });
      if (error) throw error;
    } catch (err) {
      if ([401, 403].includes(err.status) || err.name === 'AuthSessionMissingError') {
        setAuth(null);
      } else {
        setError(err.code === 'same_password' ? 'Choose a different password.'
          : 'Unable to save. Try a stronger password or request a new link.');
      }
      setSaving(false);
      return;
    }
    // The password change has already succeeded even if logout is offline.
    clearRecovery();
    await auth.signOut().catch(() => {});
    navigate('/login', { replace: true, state: { passwordChanged: true } });
  }

  return (
    <Panel title="Set a new password">
      {auth === undefined ? <p role="status">Checking your link…</p> : !auth ? (
        <>
          <p role="alert">This reset link is missing, expired or already used.</p>
          <Link className="auth-link" to="/forgot-password" replace>Request a new link</Link>
        </>
      ) : (
        <form className="login-form" onSubmit={update}>
          <p>Use at least 8 characters.</p>
          <div className="form-group">
            <label htmlFor="password">New password</label>
            <input type="password" name="password" id="password" autoComplete="new-password" minLength={8} required />
          </div>
          <div className="form-group">
            <label htmlFor="confirmation">Confirm new password</label>
            <input type="password" name="confirmation" id="confirmation" autoComplete="new-password" minLength={8} required />
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="login-btn" disabled={saving}>{saving ? 'Saving…' : 'Save new password'}</button>
        </form>
      )}
    </Panel>
  );
}
