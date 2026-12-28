import { Check, MonitorSmartphone, Unplug } from 'lucide-react';
import type { Account } from '../hooks/useAccount';
import type { Obs } from '../hooks/useObs';
import { isHandheld, type Remote } from '../hooks/useRemote';
import { ObsForm, ObsSteps } from './ObsForm';
import { Accordion } from './ui';

const SITE = window.location.host;

/** What a phone or tablet shows until a computer shares its OBS. */
function RemoteGuide({ obs, account, remote, onAuth }: { obs: Obs; account: Account; remote: Remote; onAuth: () => void }) {
  if (!account.signedIn) return <>
    <p className="hint">OBS runs on your computer. Sign in here with the same account to control it from this device.</p>
    <div className="actions"><button type="button" className="btn btn-primary" disabled={account.status === 'loading'} onClick={onAuth}>Sign in</button></div>
  </>;
  const busy = obs.state === 'connecting';
  return <>
    <p className={`waiting ${remote.hostReady ? 'is-ready' : ''}`} role="status"><i aria-hidden="true" />{busy ? 'Connecting to your computer' : remote.hostReady ? 'Your computer is ready' : remote.online ? 'Waiting for your computer' : 'Reaching STREAMLINE'}</p>
    {remote.hostReady && !busy && <div className="actions"><button type="button" className="btn btn-primary" onClick={() => void remote.control()}>Connect</button></div>}
    {!remote.hostReady && <ol className="steps">
      <li>On your computer, open OBS and <b>{SITE}</b>.</li>
      <li>Sign in there as <b>{account.user?.email}</b>.</li>
      <li>Press <b>Connect OBS</b> on the computer, and keep that tab open.</li>
      <li>This device then connects by itself.</li>
    </ol>}
    {obs.error && <p className="error" role="alert">{obs.error}</p>}
  </>;
}

function Sharing({ account, remote, onAuth }: { account: Account; remote: Remote; onAuth: () => void }) {
  const { share, sharing } = remote;
  const count = share.remotes;
  return <div className={`sync ${count ? 'is-done' : ''}`} role="status">
    <span className="tile">{count ? <Check size={18} /> : <MonitorSmartphone size={18} />}</span>
    <span><strong>{count ? `${count} other ${count === 1 ? 'device is' : 'devices are'} connected` : 'Control OBS from your phone or tablet'}</strong>
      <small>{!account.signedIn ? 'Sign in on this computer and on your other device.' : !sharing ? 'Turned off in Settings.' : count ? 'Keep this tab open while you use it.' : `Open ${SITE} there and sign in as ${account.user?.email}. Keep this tab open.`}</small></span>
    {!account.signedIn && <button type="button" className="btn" onClick={onAuth}>Sign in</button>}
  </div>;
}

export function ObsConnection({ obs, account, remote, onAuth, onConnected, onDisconnect }: { obs: Obs; account: Account; remote: Remote; onAuth: () => void; onConnected?: () => void; onDisconnect?: () => void }) {
  if (obs.connected) return <>
    <dl className="details">
      <div><dt>{obs.remote ? 'Connected through' : 'Address'}</dt><dd>{obs.remote ? 'Your computer' : <code>{obs.host.replace('ws://', '')}</code>}</dd></div>
      <div><dt>Scenes</dt><dd>{obs.scenes.length}</dd></div>
      <div><dt>Audio sources</dt><dd>{obs.audio.length}</dd></div>
    </dl>
    {!obs.remote && <Sharing account={account} remote={remote} onAuth={onAuth} />}
    <div className="actions"><button type="button" className="btn" onClick={() => { if (obs.remote) remote.leave(); else void obs.disconnect(); onDisconnect?.(); }}><Unplug size={16} />Disconnect</button></div>
  </>;
  if (isHandheld) return <RemoteGuide obs={obs} account={account} remote={remote} onAuth={onAuth} />;
  return <>
    {remote.hostReady && <div className="sync is-done"><span className="tile"><MonitorSmartphone size={18} /></span><span><strong>OBS is open on another computer</strong><small>You can control it from here.</small></span><button type="button" className="btn" onClick={() => void remote.control()}>Control it</button></div>}
    <ObsForm obs={obs} onConnected={onConnected} />
    <Accordion title="Where do I find these?"><ObsSteps /></Accordion>
  </>;
}
