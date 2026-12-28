import type { CSSProperties, ReactNode } from 'react';
import { Check, Command, Eye, EyeOff, Lock, Monitor, Repeat2, Save, Unlock, Video } from 'lucide-react';
import { itemKey, type Obs } from '../hooks/useObs';
import { byRelevance } from '../lib/audio';
import { Empty, Heading } from '../components/Frame';
import { LinkIcon, OnAirIcon, SpeakerIcon } from '../components/icons';
import { PrimaryButton } from '../components/ui';

export function StreamDeck({ obs, onConnect, onEndStream }: { obs: Obs; onConnect: () => void; onEndStream: () => void }) {
  let order = 0;
  type KeyProps = { id: string; icon: ReactNode; label: string; state: string; on?: boolean; live?: boolean; off?: boolean; busy?: boolean; disabled?: boolean; onPress: () => void; corner?: ReactNode };
  const key = ({ id, icon, label, state, on, live, off, busy, disabled, onPress, corner }: KeyProps) => {
    const failed = obs.failed?.key === id;
    return <div key={failed ? `${id}-${obs.failed!.id}` : id} className={`key ${live ? 'is-live' : on ? 'is-on' : ''} ${off ? 'is-off' : ''} ${failed ? 'has-failed' : ''} ${obs.justConnected ? 'is-arriving' : ''}`} style={{ '--order': order++ } as CSSProperties}>
      <button type="button" className="key-press" aria-pressed={on ?? live} aria-busy={busy || obs.isPending(id)} disabled={disabled} title={label} onClick={onPress}><span className="tile">{icon}</span><strong>{label}</strong><small>{state}</small></button>
      {corner}
    </div>;
  };
  const moving = obs.phase === 'starting' || obs.phase === 'stopping';
  const muted = obs.audio.filter(source => source.muted).length;
  return <>
    <Heading first="Stream" second="deck" text="Your essential OBS controls, one tap away.">{!obs.connected && <PrimaryButton label="Connect OBS" payoff="Take control" icon={<LinkIcon />} onClick={onConnect} />}</Heading>
    {!obs.connected ? <section className="panel deck"><Empty icon={Command} title="Connect OBS to load your keys" text="Your scenes, audio and sources become keys on this deck." /></section>
      : <section className="panel deck">
        <h2>Broadcast</h2>
        <div className="keys keys-four">
          {key({ id: 'stream', icon: <OnAirIcon size={22} />, label: obs.live ? 'End stream' : 'Start stream', state: obs.phase === 'starting' ? 'Starting' : obs.phase === 'stopping' ? 'Ending' : obs.live ? 'Live now' : 'Off', live: obs.live, busy: moving, disabled: moving, onPress: () => (obs.live ? onEndStream() : void obs.startStream()) })}
          {key({ id: 'record', icon: <Video size={22} />, label: obs.recording ? 'Stop recording' : 'Record', state: obs.recording ? 'Recording' : 'Off', live: obs.recording, onPress: () => void obs.toggleRecording() })}
          {key({ id: 'replay', icon: <Repeat2 size={22} />, label: 'Replay buffer', state: obs.replayActive ? 'On' : 'Off', on: obs.replayActive, onPress: () => void obs.toggleReplay() })}
          {key({ id: 'save', icon: obs.replaySaved ? <Check size={22} /> : <Save size={22} />, label: 'Save replay', state: obs.replaySaved ? 'Saved' : obs.replayActive ? 'Ready' : 'Turn on the buffer first', disabled: !obs.replayActive, onPress: () => void obs.saveReplay() })}
        </div>
        {obs.scenes.length > 0 && <><h2>Scenes</h2><div className="keys">{obs.scenes.map(scene => { const on = scene === obs.currentScene; return key({ id: `scene:${scene}`, icon: <Monitor size={22} />, label: scene, state: on ? (obs.live ? 'On air' : 'On program') : 'Switch', on: on && !obs.live, live: on && obs.live, onPress: () => void obs.switchScene(scene) }); })}</div></>}
        {obs.audio.length > 0 && <><h2>Audio <span>{obs.audio.length} sources{muted ? `, ${muted} muted` : ''}</span></h2><div className="keys">{byRelevance(obs.audio, obs.sceneItems, obs.currentScene).map(source => key({ id: `audio:${source.inputName}`, icon: <SpeakerIcon muted={source.muted} size={22} />, label: source.inputName, state: source.muted ? 'Muted' : 'Sound on', on: !source.muted, off: source.muted, onPress: () => void obs.toggleMute(source) }))}</div></>}
        {obs.currentItems.length > 0 && <><h2>Sources <span>in {obs.currentScene}</span></h2><div className="keys">{obs.currentItems.map(item => { const id = itemKey(item); return key({ id: `show:${id}`, icon: item.enabled ? <Eye size={22} /> : <EyeOff size={22} />, label: item.sourceName, state: item.enabled ? 'Visible' : 'Hidden', on: item.enabled, off: !item.enabled, onPress: () => void obs.toggleVisible(item),
          corner: <button type="button" className={`icon-btn key-lock ${item.locked ? 'is-on' : ''}`} aria-pressed={item.locked} aria-label={`Lock ${item.sourceName}`} title={item.locked ? 'Unlock' : 'Lock'} disabled={obs.isPending(`lock:${id}`)} onClick={() => void obs.toggleLock(item)}>{item.locked ? <Lock size={15} /> : <Unlock size={15} />}</button> }); })}</div></>}
      </section>}
  </>;
}
