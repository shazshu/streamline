import { Activity, Eye, Gauge, Radio, RefreshCw, Twitch } from 'lucide-react';
import type { Account } from '../hooks/useAccount';
import type { Obs } from '../hooks/useObs';
import { Empty, Heading, Metric } from '../components/Frame';
import { PrimaryButton } from '../components/ui';

const time = (value: string) => new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function Analytics({ account, obs, onAuth }: { account: Account; obs: Obs; onAuth: () => void }) {
  const { channel, twitchStatus } = account;
  const stream = channel?.stream;
  const failed = twitchStatus === 'error' || account.channelStatus === 'error';
  const waiting = account.status === 'loading' || (account.signedIn && !failed && twitchStatus !== 'disconnected');
  const measured = obs.connected && obs.stats.sampledAt > 0;
  return <>
    <Heading first="Stream" second="analytics" text="Your Twitch channel and stream health, as they are right now.">
      {channel && <><span className="hint">Checked at {time(channel.fetchedAt)}</span><button type="button" className="btn" disabled={account.channelRefreshing} onClick={() => void account.loadChannel()}><RefreshCw size={16} className={account.channelRefreshing ? 'i-spin' : ''} />Refresh</button></>}
    </Heading>
    {channel && stream ? <section className="panel channel">
      <div className="channel-id">{channel.channel.profileImageUrl ? <img src={channel.channel.profileImageUrl} alt="" /> : <span className="tile"><Twitch size={24} /></span>}
        <span className="two-line"><strong>{channel.channel.displayName}</strong><small>@{channel.channel.login}</small></span><span className={`pill pill-${stream.live ? 'live' : 'idle'}`}><i aria-hidden="true" />{stream.live ? 'Live' : 'Offline'}</span></div>
      {stream.live ? <div className="channel-live">{stream.thumbnailUrl && <img src={stream.thumbnailUrl.replace('{width}', '640').replace('{height}', '360')} width={640} height={360} alt="Latest frame of your stream" />}
        <div><h2>{stream.title || 'No title set'}</h2><p className="hint">{stream.gameName || 'No category set'}{stream.startedAt ? `, live since ${time(stream.startedAt)}` : ''}</p></div></div>
        : <p className="hint">You are not live. Your title, category and viewers appear here when you start streaming.</p>}
      {account.channelStatus === 'error' && <p className="error" role="alert">{account.channelError} These are the last figures that loaded.</p>}
    </section> : <section className="panel" aria-busy={waiting}>
      <Empty icon={Twitch} title={waiting ? 'Loading your channel' : failed ? 'Twitch did not load' : 'Connect your Twitch channel'} text={waiting ? 'This takes a moment.' : failed ? account.twitchError || account.channelError : account.signedIn ? 'See your live status, title and viewers here.' : 'Sign in first, then connect Twitch to see your live status and viewers.'}>
        {!waiting && <PrimaryButton label={failed ? 'Try again' : account.signedIn ? 'Connect Twitch' : 'Sign in'} disabled={account.twitchBusy} onClick={() => { if (failed) void (twitchStatus === 'error' ? account.loadTwitch() : account.loadChannel()); else if (account.signedIn) void account.connectTwitch(); else onAuth(); }} />}
      </Empty>
    </section>}
    <div className="metrics">
      <Metric label="Viewers" value={stream?.live ? stream.viewerCount.toLocaleString() : '–'} detail={stream?.live ? 'Watching now' : channel ? 'You are offline' : 'Needs Twitch'} icon={Eye} />
      <Metric label="Frame rate" value={measured ? String(obs.stats.fps) : '–'} detail={obs.connected ? 'Frames per second' : 'Needs OBS'} icon={Gauge} />
      <Metric label="Dropped frames" value={measured ? obs.stats.dropped.toLocaleString() : '–'} detail={obs.connected ? 'From OBS' : 'Needs OBS'} icon={Activity} />
      <Metric label="Twitch" value={channel ? (stream?.live ? 'Live' : 'Offline') : '–'} detail={channel ? 'Channel status' : 'Needs Twitch'} icon={Radio} tone={stream?.live ? 'live' : ''} />
    </div>
  </>;
}
