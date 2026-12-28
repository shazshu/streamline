import { Activity, AudioLines, Check, ChevronRight, Gauge, Monitor, Radio, Save, Video, WandSparkles, X, type LucideIcon } from 'lucide-react';
import type { Account } from '../hooks/useAccount';
import type { Obs } from '../hooks/useObs';
import { isHandheld } from '../hooks/useRemote';
import { firstMic, type Check as ReadyCheck } from '../lib/ready';
import type { Page } from '../types';
import { Heading, Metric, Panel } from '../components/Frame';
import { ScenePicture } from '../components/Rows';
import { LinkIcon, OnAirIcon } from '../components/icons';
import { LiveClock, PrimaryButton } from '../components/ui';

type Props = { obs: Obs; account: Account; checks: ReadyCheck[]; go: (page: Page) => void; onConnect: () => void; onEndStream: () => void; onAuth: () => void; guestNote: boolean; onDismissGuest: () => void };

export function Overview({ obs, account, checks, go, onConnect, onEndStream, onAuth, guestNote, onDismissGuest }: Props) {
  const { stats, connected, live } = obs;
  const moving = obs.phase === 'starting' || obs.phase === 'stopping';
  const done = checks.filter(check => check.done).length;
  const mic = firstMic(obs);
  const waiting = connected && !stats.sampledAt;
  const share = stats.total ? (stats.dropped / stats.total) * 100 : 0;
  const Tool = ({ icon: Icon, title, text, to }: { icon: LucideIcon; title: string; text: string; to: Page }) => <button type="button" className="tool" onClick={() => go(to)}><span className="tile"><Icon size={18} /></span><span className="two-line"><strong>{title}</strong><small>{text}</small></span><ChevronRight size={17} /></button>;

  return <>
    <Heading first="Command" second="centre" text={live ? `You are live on ${obs.currentScene}.` : connected ? 'OBS is connected. Go live when you are ready.' : isHandheld ? 'Control the OBS on your computer from here.' : 'Connect OBS to control your stream from here.'}>
      {!connected && <PrimaryButton label={obs.state === 'connecting' ? 'Connecting' : isHandheld ? 'Connect to computer' : obs.wasConnected ? 'Reconnect OBS' : 'Connect OBS'} payoff={obs.state === 'connecting' ? undefined : 'Take control'} icon={<LinkIcon />} disabled={obs.state === 'connecting'} onClick={onConnect} />}
    </Heading>

    <div className="metrics">
      <Metric label="Stream" value={obs.phase === 'starting' ? 'Starting' : live ? 'Live' : 'Offline'} detail={live ? (stats.bitrate ? `${stats.bitrate.toLocaleString()} kb/s` : 'Broadcasting now') : 'Not broadcasting'} icon={Radio} tone={live ? 'live' : ''} />
      <Metric label="Frame rate" value={connected && !waiting ? String(stats.fps) : '–'} detail={connected ? 'Frames per second' : 'Needs OBS'} icon={Gauge} />
      <Metric label="Dropped frames" value={connected && !waiting ? stats.dropped.toLocaleString() : '–'} detail={connected ? (share >= 0.1 ? `${share.toFixed(1)}% of this stream` : 'Nothing to worry about') : 'Needs OBS'} icon={Activity} tone={share >= 1 ? 'warn' : ''} />
      <Metric label="Recording" value={obs.recording ? 'On' : 'Off'} detail={obs.recording ? 'Saving on your computer' : 'Not recording'} icon={Video} tone={obs.recording ? 'live' : ''} />
    </div>

    <div className="grid grid-wide">
      <Panel title="Live control" action={<button type="button" className="text-btn" onClick={() => go('production')}>Open production</button>}>
        <div className={`preview ${live ? 'is-live' : ''} ${obs.justConnected ? 'is-arriving' : ''}`}>
          {connected && obs.currentScene ? <ScenePicture obs={obs} scene={obs.currentScene} /> : <div className="preview-idle"><span className="empty-icon"><OnAirIcon size={24} /></span><strong>Your stream starts here</strong><small>The scene on program shows here once OBS is connected.</small></div>}
          {connected && <div className="preview-bar"><span className={`pill pill-${live ? 'live' : 'idle'}`}><i aria-hidden="true" />{live ? 'On air' : 'Standby'}</span><strong>{obs.currentScene || 'No scene selected'}</strong>{live && <span className="clock"><LiveClock durationMs={stats.durationMs} sampledAt={stats.sampledAt} /></span>}</div>}
        </div>
        <div className="actions controls">
          {live ? <button type="button" className="btn btn-danger" disabled={moving} onClick={onEndStream}>{obs.phase === 'stopping' ? 'Ending' : 'End stream'}</button>
            : <PrimaryButton label={moving ? 'Starting' : 'Start stream'} payoff={connected && !moving && obs.currentScene ? `Go live on ${obs.currentScene}` : undefined} icon={<OnAirIcon />} disabled={!connected || moving} onClick={() => void obs.startStream()} />}
          <button type="button" className="btn" disabled={!connected || obs.isPending('record')} onClick={() => void obs.toggleRecording()}><Video size={17} />{obs.recording ? 'Stop recording' : 'Record'}</button>
          {obs.replayActive && <button type="button" className="btn" disabled={obs.isPending('save')} onClick={() => void obs.saveReplay()}>{obs.replaySaved ? <Check size={17} /> : <Save size={17} />}{obs.replaySaved ? 'Replay saved' : 'Save replay'}</button>}
        </div>
      </Panel>

      <Panel title="OBS status" className="status-panel">
        <div className={`orbit-box is-${obs.state}`}>
          <div className="orbit" aria-hidden="true"><span className="orbit-ring" /><span className="orbit-ring" /><span className="orbit-path"><i /></span><span className="orbit-core"><Monitor size={26} /></span></div>
          <strong>{connected ? 'Connected' : obs.state === 'connecting' ? 'Looking for OBS' : 'Not connected'}</strong>
          <small>{connected ? `${obs.scenes.length} ${obs.scenes.length === 1 ? 'scene' : 'scenes'}, ${obs.audio.length} audio ${obs.audio.length === 1 ? 'source' : 'sources'}` : isHandheld ? 'OBS runs on your computer' : 'Open OBS on this computer first'}</small>
        </div>
        <div className="panel-foot">{obs.remote || isHandheld ? <span><small>Through</small><span>Your computer</span></span> : <span><small>Address</small><code>{obs.host.replace('ws://', '')}</code></span>}<button type="button" className="text-btn" onClick={onConnect}>{connected ? 'Manage' : 'Set up'}</button></div>
      </Panel>
    </div>

    <div className="grid">
      <Panel title="Production tools"><div className="tools">
        <Tool icon={WandSparkles} title="AI stream producer" text="Write a title, description and tags" to="producer" />
        <Tool icon={AudioLines} title="Audio and scenes" text="Set levels, switch scenes, show or hide sources" to="production" />
        <Tool icon={Gauge} title="Stream analytics" text="See your Twitch channel and stream health" to="analytics" />
      </div></Panel>
      <Panel title="Stream readiness" note={`${done} of ${checks.length}`}>
        <div className="progress" role="progressbar" aria-label="Stream readiness" aria-valuemin={0} aria-valuemax={checks.length} aria-valuenow={done}><span style={{ transform: `scaleX(${done / checks.length})` }} /></div>
        <ul className="checks">{checks.map(check => <li key={check.id} className={check.done ? 'is-done' : ''}><span className="tick" aria-hidden="true">{check.done && <Check size={13} strokeWidth={3.5} />}</span><span>{check.label}<span className="sr-only">{check.done ? ', done' : ', not done'}</span></span>
          {!check.done && check.id === 'obs' && <button type="button" className="text-btn" onClick={onConnect}>Connect</button>}
          {!check.done && connected && check.id === 'sound' && mic && <button type="button" className="text-btn" onClick={() => void obs.toggleMute(mic)}>Unmute {mic.inputName}</button>}
          {!check.done && check.id === 'title' && <button type="button" className="text-btn" onClick={() => go('producer')}>Write one</button>}
        </li>)}</ul>
      </Panel>
    </div>

    {account.status === 'guest' && guestNote && <div className="guest"><span><strong>You are using STREAMLINE as a guest.</strong> OBS works fully. Twitch and workspaces need an account.</span><button type="button" className="btn" onClick={onAuth}>Create an account</button><button type="button" className="icon-btn" aria-label="Dismiss" onClick={onDismissGuest}><X size={17} /></button></div>}
  </>;
}
