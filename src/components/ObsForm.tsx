import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { Obs } from '../hooks/useObs';
import { LinkIcon } from './icons';
import { PrimaryButton } from './ui';

export function ObsForm({ obs, onConnected }: { obs: Obs; onConnected?: () => void }) {
  const [show, setShow] = useState(false);
  const busy = obs.state === 'connecting';
  return <form className="form" onSubmit={event => { event.preventDefault(); void obs.connect().then(ok => { if (ok) onConnected?.(); }); }}>
    <label className="field"><span>OBS address</span>
      <input className="mono" value={obs.host} onChange={event => obs.setHost(event.target.value)} spellCheck={false} autoCapitalize="none" autoComplete="off" required />
    </label>
    <div className="field"><label htmlFor="obs-password">Password</label>
      <span className="field-with-button">
        <input id="obs-password" type={show ? 'text' : 'password'} value={obs.password} onChange={event => obs.setPassword(event.target.value)} autoComplete="off" placeholder="Leave empty if OBS has none" />
        <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(value => !value)}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
      </span>
      <small>Goes straight to OBS. STREAMLINE never saves it.</small>
    </div>
    {obs.error && <p className="error" role="alert">{obs.error}</p>}
    <div className="actions">
      <PrimaryButton type="submit" disabled={busy} label={busy ? 'Connecting' : obs.connected ? 'Reconnect OBS' : 'Connect OBS'} payoff={busy || obs.connected ? undefined : 'Take control'} icon={<LinkIcon />} />
    </div>
  </form>;
}

export function ObsSteps() {
  return <ol className="steps">
    <li>Open OBS on this computer.</li>
    <li>In OBS, open <b>Tools</b>, then <b>WebSocket Server Settings</b>.</li>
    <li>Tick <b>Enable WebSocket server</b>.</li>
    <li>Press <b>Show Connect Info</b> and copy the password into STREAMLINE.</li>
  </ol>;
}
