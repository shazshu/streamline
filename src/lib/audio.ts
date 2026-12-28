import type { AudioSource, SceneItem } from '../types';

export const isMic = (source: AudioSource) => /input_capture|coreaudio_input|pulse_input|alsa/.test(source.inputKind ?? '') || /\bmic|aux\b|microphone/i.test(source.inputName);

/** Mics and always-on audio first, then what the current scene is showing, then everything else. */
export function byRelevance(audio: AudioSource[], items: SceneItem[], currentScene: string) {
  const rank = (source: AudioSource) => {
    if (isMic(source)) return 0;
    const uses = items.filter(item => item.sourceName === source.inputName);
    if (!uses.length) return 1;
    return uses.some(item => item.sceneName === currentScene && item.enabled) ? 2 : 3;
  };
  return audio.map((source, index) => ({ source, index, rank: rank(source) })).sort((a, b) => a.rank - b.rank || a.index - b.index).map(entry => entry.source);
}
