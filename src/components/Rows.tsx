import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Eye, EyeOff, Lock, Unlock } from 'lucide-react';
import { itemKey, type Obs } from '../hooks/useObs';
import { byRelevance } from '../lib/audio';
import { SpeakerIcon } from './icons';
import { Glide } from './ui';

export function ScenePicture({ obs, scene }: { obs: Obs; scene: string }) {
  const src = obs.previews[scene];
  return src ? <img className="shot" src={src} alt="" /> : <span className="shot shot-empty" />;
}

export function SceneRows({ obs }: { obs: Obs }) {
  if (!obs.scenes.length) return <p className="hint">OBS has no scenes yet. Add one in OBS and it appears here.</p>;
  return <div className={`scenes ${obs.live ? 'is-live' : ''}`}>
    <Glide className="scene-marker" />
    {obs.scenes.map(scene => {
      const on = scene === obs.currentScene;
      return <button type="button" key={scene} className="scene" data-on={on} aria-pressed={on} aria-busy={obs.isPending(`scene:${scene}`)} title={scene} onClick={() => { if (!on) void obs.switchScene(scene); }}>
        <ScenePicture obs={obs} scene={scene} /><strong>{scene}</strong><small>{on ? (obs.live ? 'On air' : 'On program') : 'Switch'}</small>
      </button>;
    })}
  </div>;
}

/** A thin level line fed by OBS about 20 times a second, so it skips React. */
function Level({ obs, name }: { obs: Obs; name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let shown = 0;
    return obs.watchLevel(name, peak => {
      const target = peak > 0 ? Math.min(1, Math.max(0, (20 * Math.log10(peak) + 60) / 60)) : 0;
      shown = target > shown ? target : Math.max(target, shown - 0.035);
      if (ref.current) ref.current.style.transform = `scaleX(${shown.toFixed(3)})`;
    });
  }, [name]);
  return <span className="level" aria-hidden="true"><span ref={ref} /></span>;
}

const db = (source: { volumeMul: number; volumeDb: number }) => (source.volumeMul <= 0 ? 'Silent' : `${source.volumeDb.toFixed(1)} dB`);

function Limited<T>({ items, limit, render }: { items: T[]; limit: number; render: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  return <><ul className="rows">{(all ? items : items.slice(0, limit)).map(render)}</ul>
    {items.length > limit && <button type="button" className="text-btn" aria-expanded={all} onClick={() => setAll(value => !value)}>{all ? 'Show fewer' : `Show all ${items.length}`}</button>}</>;
}

export function AudioRows({ obs, limit }: { obs: Obs; limit: number }) {
  if (!obs.audio.length) return <p className="hint">OBS has no audio sources. Add a microphone or desktop audio in OBS.</p>;
  return <Limited items={byRelevance(obs.audio, obs.sceneItems, obs.currentScene)} limit={limit} render={source => {
    const level = Math.min(2, Math.max(0, source.volumeMul));
    return <li key={source.inputName} className={`row audio-row ${source.muted ? 'is-off' : ''}`}>
      <button type="button" className="tile" aria-pressed={!source.muted} aria-label={`${source.inputName} sound`} title={source.muted ? 'Unmute' : 'Mute'} disabled={obs.isPending(`audio:${source.inputName}`)} onClick={() => void obs.toggleMute(source)}><SpeakerIcon muted={source.muted} /></button>
      <span className="row-main"><strong title={source.inputName}>{source.inputName}</strong><Level obs={obs} name={source.inputName} /></span>
      <input type="range" min="0" max="2" step="0.01" value={level} style={{ '--level': level / 2 } as CSSProperties} aria-label={`${source.inputName} volume`} aria-valuetext={db(source)} onChange={event => void obs.setVolume(source, Number(event.target.value))} />
      <span className="row-value">{source.muted ? 'Muted' : db(source)}</span>
    </li>;
  }} />;
}

export function SourceRows({ obs, limit }: { obs: Obs; limit: number }) {
  if (!obs.currentItems.length) return <p className="hint">This scene has no sources.</p>;
  return <Limited items={obs.currentItems} limit={limit} render={item => {
    const key = itemKey(item);
    return <li key={key} className={`row ${item.enabled ? '' : 'is-off'}`}>
      <button type="button" className="tile" aria-pressed={item.enabled} aria-label={`Show ${item.sourceName}`} title={item.enabled ? 'Hide' : 'Show'} disabled={obs.isPending(`show:${key}`)} onClick={() => void obs.toggleVisible(item)}>{item.enabled ? <Eye size={18} /> : <EyeOff size={18} />}</button>
      <span className="row-main"><strong title={item.sourceName}>{item.sourceName}</strong></span>
      <span className="row-value">{item.enabled ? 'Visible' : 'Hidden'}</span>
      <button type="button" className={`icon-btn ${item.locked ? 'is-on' : ''}`} aria-pressed={item.locked} aria-label={`Lock ${item.sourceName}`} title={item.locked ? 'Unlock' : 'Lock'} disabled={obs.isPending(`lock:${key}`)} onClick={() => void obs.toggleLock(item)}>{item.locked ? <Lock size={16} /> : <Unlock size={16} />}</button>
    </li>;
  }} />;
}
