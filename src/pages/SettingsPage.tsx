import { Check, LogIn, LogOut, ShieldCheck, Twitch, Unplug, UserPlus, UserRound } from 'lucide-react';
import type { Account } from '../hooks/useAccount';
import type { Obs } from '../hooks/useObs';
import type { AuthMode } from '../components/AccountDialogs';
import type { Theme } from '../types';
import { Heading, Panel, Switch } from '../components/Frame';
import { ObsForm, ObsSteps } from '../components/ObsForm';
import { Accordion } from '../components/ui';

type Props = { obs: Obs; account: Account; theme: Theme; onTheme: () => void; previewsOn: boolean; onPreviews: () => void; onAuth: (mode: AuthMode) => void; onDisconnectTwitch: () => void };
const Tag = ({ on, children }: { on: boolean; children: string }) => <span className={`tag ${on ? 'is-on' : ''}`}>{on && <Check size={14} />}{children}</span>;

export function SettingsPage({ obs, account, theme, onTheme, previewsOn, onPreviews, onAuth, onDisconnectTwitch }: Props) {
  const twitchOn = account.twitchStatus === 'connected' && account.twitch;
  return <>
    <Heading first="System" second="settings" text="Your account, connections and preferences." />
    <div className="grid columns">
      <div className="column">
        <Panel title="Your account" action={<Tag on={account.signedIn}>{account.signedIn ? 'Signed in' : 'Guest'}</Tag>}>
          <div className="identity"><span className="tile"><UserRound size={19} /></span><span className="two-line"><strong>{account.user?.name ?? 'Guest access'}</strong><small>{account.user?.email ?? 'Your preferences stay in this browser'}</small></span></div>
          <div className="actions">{account.signedIn ? <button type="button" className="btn" onClick={() => void account.signOut()}><LogOut size={16} />Sign out</button> : <><button type="button" className="btn" onClick={() => onAuth('signup')}><UserPlus size={16} />Create an account</button><button type="button" className="btn btn-quiet" onClick={() => onAuth('signin')}><LogIn size={16} />Sign in</button></>}</div>
        </Panel>
        <Panel title="Twitch account" action={<Tag on={Boolean(twitchOn)}>{twitchOn ? 'Connected' : account.twitchStatus === 'loading' && account.signedIn ? 'Checking' : account.twitchStatus === 'error' ? 'Unavailable' : 'Not connected'}</Tag>}>
          <div className="identity"><span className="tile"><Twitch size={19} /></span><span className="two-line"><strong>{twitchOn ? `@${account.twitch!.username}` : 'Twitch'}</strong><small>{twitchOn ? `Channel ID ${account.twitch!.twitchUserId}` : account.signedIn ? 'Sets your stream title and shows your viewers' : 'Sign in to STREAMLINE first'}</small></span></div>
          {account.twitchError && <p className="error" role="alert">{account.twitchError}</p>}
          {account.signedIn && <div className="actions">{twitchOn ? <><button type="button" className="btn" disabled={account.twitchBusy} onClick={() => void account.loadTwitch()}>Check again</button><button type="button" className="btn btn-quiet" disabled={account.twitchBusy} onClick={onDisconnectTwitch}><Unplug size={16} />Disconnect</button></>
            : <><button type="button" className="btn" disabled={account.twitchBusy || account.twitchStatus === 'loading' || !account.workspaceId} onClick={() => void account.connectTwitch()}><Twitch size={16} />{account.twitchBusy ? 'Opening Twitch' : 'Connect Twitch'}</button>{account.twitchStatus === 'error' && <button type="button" className="btn btn-quiet" onClick={() => void (account.workspaceId ? account.loadTwitch() : account.reloadWorkspaces())}>Check again</button>}</>}</div>}
          <p className="note"><ShieldCheck size={17} /><span>You approve access on Twitch. The access keys are encrypted before they are stored.</span></p>
        </Panel>
      </div>
      <div className="column">
        <Panel title="OBS connection" action={<Tag on={obs.connected}>{obs.connected ? 'Connected' : 'Not connected'}</Tag>}>
          {obs.connected ? <><dl className="details"><div><dt>Address</dt><dd><code>{obs.host.replace('ws://', '')}</code></dd></div><div><dt>Scenes</dt><dd>{obs.scenes.length}</dd></div><div><dt>Audio sources</dt><dd>{obs.audio.length}</dd></div></dl><div className="actions"><button type="button" className="btn" onClick={() => void obs.disconnect()}><Unplug size={16} />Disconnect</button></div></>
            : <><ObsForm obs={obs} /><Accordion title="Where do I find these?"><ObsSteps /></Accordion></>}
        </Panel>
        <Panel title="Preferences">
          <Switch label="Dark mode" detail={theme === 'dark' ? 'On' : 'Off'} on={theme === 'dark'} onChange={onTheme} />
          <Switch label="Live scene pictures" detail="Turn this off if your game loses frames while OBS is connected" on={previewsOn} onChange={onPreviews} />
          <dl className="details"><div><dt>Version</dt><dd>0.1.0</dd></div></dl>
        </Panel>
      </div>
    </div>
  </>;
}
