import type { Obs } from '../hooks/useObs';
import { byRelevance, isMic } from './audio';
import type { Plan } from './plan';

export type Check = { id: 'obs' | 'scenes' | 'sound' | 'title'; label: string; done: boolean };

/** What is worth doing before going live. Every item is read from real state. */
export function readyChecks(obs: Obs, plan: Plan | null): Check[] {
  const mics = obs.audio.filter(isMic);
  return [
    { id: 'obs', label: 'OBS connected', done: obs.connected },
    { id: 'scenes', label: 'Scene on program', done: Boolean(obs.currentScene) },
    { id: 'sound', label: mics.length ? 'Microphone on' : 'Sound on', done: (mics.length ? mics : obs.audio).some(source => !source.muted) },
    { id: 'title', label: 'Title and description written', done: Boolean(plan) },
  ];
}
export const firstMic = (obs: Obs) => byRelevance(obs.audio, obs.sceneItems, obs.currentScene)[0];
