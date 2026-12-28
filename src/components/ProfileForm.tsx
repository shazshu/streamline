import { useRef, useState, type FormEvent } from 'react';
import { ImageUp, LogOut, Trash2 } from 'lucide-react';
import type { Account } from '../hooks/useAccount';
import { readAvatar } from '../lib/avatar';
import { Avatar } from './Avatar';

export function ProfileForm({ account }: { account: Account }) {
  const user = account.user!;
  const [name, setName] = useState(user.name);
  const [image, setImage] = useState(user.image ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const trimmed = name.replace(/\s+/g, ' ').trim();
  const changes = { ...(trimmed !== user.name && { name: trimmed }), ...(image !== (user.image ?? null) && { image }) };
  const changed = Object.keys(changes).length > 0;

  async function choose(picked?: File) {
    if (!picked) return;
    setError('');
    try { setImage(await readAvatar(picked)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'That picture could not be read.'); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !changed) return;
    if (changes.name !== undefined && trimmed.length < 2) { setError('A username needs at least 2 characters.'); return; }
    setBusy(true);
    setError('');
    try { await account.updateProfile(changes); setName(trimmed); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your profile.'); }
    finally { setBusy(false); }
  }

  return <form className="form" onSubmit={save}>
    <div className="profile-edit">
      <Avatar name={trimmed} image={image} large />
      <div className="actions">
        <button type="button" className="btn" onClick={() => file.current?.click()}><ImageUp size={16} />{image ? 'Change picture' : 'Add a picture'}</button>
        {image && <button type="button" className="btn btn-quiet" onClick={() => setImage(null)}><Trash2 size={16} />Remove</button>}
      </div>
      <input ref={file} type="file" accept="image/*" hidden aria-label="Profile picture" onChange={event => { void choose(event.target.files?.[0]); event.target.value = ''; }} />
    </div>
    <label className="field"><span>Username</span><input value={name} maxLength={40} autoComplete="nickname" onChange={event => setName(event.target.value)} /><small>Signed in with {user.email}</small></label>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="actions"><button type="submit" className="btn btn-primary" disabled={!changed || busy}>{busy ? 'Saving' : 'Save profile'}</button><button type="button" className="btn btn-quiet" onClick={() => void account.signOut()}><LogOut size={16} />Sign out</button></div>
  </form>;
}
