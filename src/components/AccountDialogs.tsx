import { useState } from 'react';
import type { Account } from '../hooks/useAccount';
import { Dialog } from './Dialog';
import { PrimaryButton } from './ui';

export type AuthMode = 'signin' | 'signup';

export function AuthDialog({ account, initial, onClose }: { account: Account; initial: AuthMode; onClose: () => void }) {
  const [mode, setMode] = useState(initial);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  async function submit(close: () => void) {
    setBusy(true);
    setError('');
    setNote('');
    try {
      if (!signup) await account.signIn(email.trim(), password);
      else if (!(await account.signUp(name.trim(), email.trim(), password))) {
        setMode('signin');
        setPassword('');
        setNote('Your account is ready. Sign in to continue.');
        return;
      }
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title={signup ? 'Create an account' : 'Sign in'} onClose={onClose}>{close => <>
    <p>{signup ? 'An account lets you connect Twitch and keep separate workspaces. OBS works without one.' : 'Sign in to use Twitch and your workspaces.'}</p>
    <form className="form" onSubmit={event => { event.preventDefault(); void submit(close); }}>
      {signup && <label className="field"><span>Name</span><input value={name} onChange={event => setName(event.target.value)} autoComplete="name" required minLength={2} /></label>}
      <label className="field"><span>Email</span><input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></label>
      <label className="field"><span>Password</span><input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete={signup ? 'new-password' : 'current-password'} required minLength={8} /><small>{signup ? 'At least 8 characters.' : ''}</small></label>
      {note && <p className="note" role="status">{note}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><PrimaryButton type="submit" disabled={busy} label={busy ? 'One moment' : signup ? 'Create account' : 'Sign in'} />
        <button type="button" className="btn btn-quiet" onClick={() => { setMode(signup ? 'signin' : 'signup'); setError(''); setNote(''); }}>{signup ? 'I have an account' : 'Create an account'}</button></div>
    </form>
  </>}</Dialog>;
}

export function WorkspaceDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <Dialog title="New workspace" onClose={onClose}>{close => <form className="form" onSubmit={event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    account.createWorkspace(name.trim()).then(close, cause => setError(cause instanceof Error ? cause.message : 'Could not create the workspace.')).finally(() => setBusy(false));
  }}>
    <p>Use a separate workspace for another channel, team or setup.</p>
    <label className="field"><span>Name</span><input autoFocus value={name} onChange={event => setName(event.target.value)} placeholder="Weekend streams" minLength={2} maxLength={48} required /></label>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="actions"><PrimaryButton type="submit" disabled={busy || name.trim().length < 2} label={busy ? 'Creating' : 'Create workspace'} /><button type="button" className="btn btn-quiet" onClick={close}>Cancel</button></div>
  </form>}</Dialog>;
}
