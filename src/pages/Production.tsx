import { AudioLines, Eye, Monitor, RefreshCw } from 'lucide-react';
import type { Obs } from '../hooks/useObs';
import { Empty, Heading, Panel, Switch } from '../components/Frame';
import { AudioRows, SceneRows, SourceRows } from '../components/Rows';
import { LinkIcon } from '../components/icons';
import { PrimaryButton, Roll } from '../components/ui';

export function Production({ obs, onConnect, onEndStream }: { obs: Obs; onConnect: () => void; onEndStream: () => void }) {
  const { connected, live, stats } = obs;
  const moving = obs.phase === 'starting' || obs.phase === 'stopping';
  const measured = connected && stats.sampledAt > 0;
  const muted = obs.audio.filter(source => source.muted).length;
  return <>
    <Heading first="Production" second="control" text={connected ? 'Switch scenes, set levels and choose what viewers see.' : 'Connect OBS to use these controls.'}>
      {connected ? <button type="button" className="btn" disabled={obs.isPending('refresh')} onClick={() => void obs.refresh()}><RefreshCw size={16} className={obs.isPending('refresh') ? 'i-spin' : ''} />Refresh</button>
        : <PrimaryButton label="Connect OBS" payoff="Take control" icon={<LinkIcon />} onClick={onConnect} />}
    </Heading>
    <div className="grid columns">
      <div className="column">
        <Panel title="Program scenes" note={connected ? `${obs.scenes.length}` : undefined}>{connected ? <SceneRows obs={obs} /> : <Empty icon={Monitor} title="No scenes yet" text="Your OBS scenes appear here, with a live picture of each." />}</Panel>
        <Panel title="Broadcast controls">
          <Switch label="Stream" detail={obs.phase === 'starting' ? 'Starting' : obs.phase === 'stopping' ? 'Ending' : live ? 'You are live' : 'Not broadcasting'} on={live || obs.phase === 'starting'} tone="live" busy={moving} disabled={!connected || moving} onChange={() => (live ? onEndStream() : void obs.startStream())} />
          <Switch label="Recording" detail={obs.recording ? 'Saving on your computer' : 'Not recording'} on={obs.recording} tone="live" disabled={!connected || obs.isPending('record')} onChange={() => void obs.toggleRecording()} />
          <Switch label="Replay buffer" detail={obs.replayActive ? 'Keeping the last moments ready to save' : 'Off'} on={obs.replayActive} disabled={!connected || obs.isPending('replay')} onChange={() => void obs.toggleReplay()} />
          {obs.replayActive && <button type="button" className="btn" disabled={obs.isPending('save')} onClick={() => void obs.saveReplay()}>{obs.replaySaved ? 'Replay saved' : 'Save replay'}</button>}
        </Panel>
        <Panel title="Stream health"><dl className="health">
          <div><dt>Frame rate</dt><dd>{measured ? <Roll value={stats.fps} /> : '–'}</dd></div>
          <div><dt>Dropped frames</dt><dd>{measured ? <Roll value={stats.dropped.toLocaleString()} /> : '–'}</dd></div>
          <div><dt>Bitrate</dt><dd>{live && stats.bitrate !== null ? <>{stats.bitrate.toLocaleString()}<small>kb/s</small></> : '–'}</dd></div>
        </dl></Panel>
      </div>
      <div className="column">
        <Panel title="Audio sources" note={connected ? `${obs.audio.length}${muted ? `, ${muted} muted` : ''}` : undefined}>{connected ? <AudioRows obs={obs} limit={6} /> : <Empty icon={AudioLines} title="No audio yet" text="Mute, unmute and set the level of every OBS audio source." />}</Panel>
        <Panel title="Source visibility" note={connected ? obs.currentScene : undefined}>{connected ? <SourceRows obs={obs} limit={6} /> : <Empty icon={Eye} title="No sources yet" text="Show, hide and lock what is in the current scene." />}</Panel>
      </div>
    </div>
  </>;
}
