import { useEffect, useRef, useState } from 'react';
import OBSWebSocket, { EventSubscription } from 'obs-websocket-js';
import type { ObsClient } from '../lib/relay';
import type { AudioSource, Notify, ObsState, SceneItem, StreamPhase, StreamStats } from '../types';

const DEFAULT_HOST = 'ws://127.0.0.1:4455';
const CONNECT_TIMEOUT_MS = 8000;
const POLL_MS = 2000;
const emptyStats: StreamStats = { fps: 0, dropped: 0, total: 0, bitrate: null, durationMs: 0, sampledAt: 0 };

const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);
export const itemKey = (item: SceneItem) => `${item.sceneName}:${item.sceneItemId}`;

function explainConnectError(error: unknown, host: string) {
  const code = (error as { code?: number })?.code;
  if (code === 4009) return 'OBS did not accept that password. Copy it from Tools, WebSocket Server Settings, Show Connect Info.';
  let url: URL;
  try {
    url = new URL(host);
  } catch {
    return 'That address is not valid. It should look like ws://127.0.0.1:4455.';
  }
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (window.location.protocol === 'https:' && url.protocol === 'ws:' && !loopback) {
    return `Browsers block a secure page from reaching ${url.host}. For now, open STREAMLINE on the computer that runs OBS.`;
  }
  return `No answer from ${url.host}. Check that OBS is open and its WebSocket server is turned on.`;
}

async function fetchSceneItems(client: ObsClient, sceneNames: string[]): Promise<SceneItem[]> {
  const perScene = await Promise.all(sceneNames.map(async sceneName => {
    const data = await client.call('GetSceneItemList', { sceneName });
    const items = await Promise.all((data.sceneItems as any[]).map(async item => {
      const [enabledData, lockedData] = await Promise.all([
        client.call('GetSceneItemEnabled', { sceneName, sceneItemId: item.sceneItemId }),
        client.call('GetSceneItemLocked', { sceneName, sceneItemId: item.sceneItemId }),
      ]);
      return {
        index: Number(item.sceneItemIndex) || 0,
        value: {
          sceneName,
          sceneItemId: Number(item.sceneItemId),
          sourceName: String(item.sourceName),
          sourceUuid: item.sourceUuid ? String(item.sourceUuid) : undefined,
          sourceType: item.inputKind ? String(item.inputKind) : undefined,
          enabled: Boolean(enabledData.sceneItemEnabled),
          locked: Boolean(lockedData.sceneItemLocked),
        } satisfies SceneItem,
      };
    }));
    // OBS counts from the bottom of its list, so the highest index is the top row.
    return items.sort((a, b) => b.index - a.index).map(item => item.value);
  }));
  return perScene.flat();
}

async function fetchAudioSources(client: ObsClient): Promise<AudioSource[]> {
  const data = await client.call('GetInputList');
  const results = await Promise.all(((data.inputs || []) as any[]).map(async (input): Promise<AudioSource | null> => {
    const inputName = String(input.inputName);
    try {
      const muteData: any = await client.call('GetInputMute', { inputName });
      let volumeMul = 1;
      let volumeDb = 0;
      try {
        const volume: any = await client.call('GetInputVolume', { inputName });
        if (Number.isFinite(Number(volume.inputVolumeMul))) volumeMul = Number(volume.inputVolumeMul);
        if (Number.isFinite(Number(volume.inputVolumeDb))) volumeDb = Number(volume.inputVolumeDb);
      } catch {
        // Keep the source available for mute control if OBS does not return its volume.
      }
      return { inputName, ...(input.inputKind ? { inputKind: String(input.inputKind) } : {}), muted: Boolean(muteData.inputMuted), volumeMul, volumeDb };
    } catch {
      // Inputs without audio do not support GetInputMute and are left out.
      return null;
    }
  }));
  return results.filter((source): source is AudioSource => source !== null);
}

async function fetchScenes(client: ObsClient) {
  const data = await client.call('GetSceneList');
  const names = [...(data.scenes as any[])]
    .sort((a, b) => (Number(b.sceneIndex) || 0) - (Number(a.sceneIndex) || 0))
    .map(scene => String(scene.sceneName));
  return { names, current: String(data.currentProgramSceneName ?? '') };
}

export function useObs(notify: Notify, showPreviews: boolean) {
  const [state, setState] = useState<ObsState>('disconnected');
  const [remote, setRemote] = useState(false);
  const [client, setClient] = useState<ObsClient | null>(null);
  const [host, setHost] = useState(() => localStorage.getItem('streamline-obs-host') || DEFAULT_HOST);
  // Never persisted: the password lives in memory until the connection succeeds.
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [wasConnected, setWasConnected] = useState(() => localStorage.getItem('streamline-obs-reconnect') === 'true');
  const [phase, setPhaseState] = useState<StreamPhase>('idle');
  const [recording, setRecording] = useState(false);
  const [replayActive, setReplayActive] = useState(false);
  const [scenes, setScenes] = useState<string[]>([]);
  const [currentScene, setCurrentScene] = useState('');
  const [sceneItems, setSceneItems] = useState<SceneItem[]>([]);
  const [audio, setAudio] = useState<AudioSource[]>([]);
  const [stats, setStats] = useState<StreamStats>(emptyStats);
  const [pending, setPending] = useState<string[]>([]);
  const [failed, setFailed] = useState<{ key: string; id: number } | null>(null);
  const [replaySaved, setReplaySaved] = useState(false);
  const [justConnected, setJustConnected] = useState(false);

  const [previews, setPreviews] = useState<Record<string, string>>({});
  const meters = useRef(new Map<string, Set<(peak: number) => void>>());

  const nextVolume = useRef(new Map<string, number>());
  const touched = useRef(new Map<string, number>());
  const remoteRef = useRef(false);
  remoteRef.current = remote;
  const active = useRef<ObsClient | null>(null);
  const phaseRef = useRef<StreamPhase>('idle');
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  function setPhase(next: StreamPhase) {
    phaseRef.current = next;
    setPhaseState(next);
  }

  function reset() {
    setClient(null);
    setRemote(false);
    setScenes([]);
    setSceneItems([]);
    setAudio([]);
    setCurrentScene('');
    setPhase('idle');
    setRecording(false);
    setReplayActive(false);
    setStats(emptyStats);
    setPending([]);
    setPreviews({});
    setJustConnected(false);
  }

  useEffect(() => () => {
    const current = active.current;
    active.current = null;
    void current?.disconnect().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!justConnected) return;
    const timer = window.setTimeout(() => setJustConnected(false), 1400);
    return () => window.clearTimeout(timer);
  }, [justConnected]);

  useEffect(() => {
    if (!replaySaved) return;
    const timer = window.setTimeout(() => setReplaySaved(false), 1200);
    return () => window.clearTimeout(timer);
  }, [replaySaved]);

  // obs-websocket v5 has no stats event, so frame and output figures are sampled.
  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    let last: { bytes: number; ms: number } | null = null;
    async function sample() {
      try {
        const [general, stream] = await Promise.all([client!.call('GetStats'), client!.call('GetStreamStatus')]) as any[];
        if (cancelled) return;
        const bytes = Number(stream.outputBytes) || 0;
        const ms = Number(stream.outputDuration) || 0;
        let bitrate: number | null = null;
        if (stream.outputActive && last && ms > last.ms && bytes >= last.bytes) bitrate = Math.round(((bytes - last.bytes) * 8) / (ms - last.ms));
        last = stream.outputActive ? { bytes, ms } : null;
        setStats({
          fps: Math.round(Number(general.activeFps) || 0),
          dropped: Number(stream.outputActive ? stream.outputSkippedFrames : general.outputSkippedFrames) || 0,
          total: Number(stream.outputActive ? stream.outputTotalFrames : general.outputTotalFrames) || 0,
          bitrate,
          durationMs: ms,
          sampledAt: Date.now(),
        });
      } catch {
        // A closed connection is handled by ConnectionClosed.
      }
    }
    void sample();
    const timer = window.setInterval(() => void sample(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [client, phase === 'live']);

  // Small pictures of each scene. The one on program refreshes often, the rest rarely, and
  // everything stops while the page is hidden, because OBS has to render each one.
  useEffect(() => {
    if (!client || !showPreviews) return;
    let cancelled = false;
    let timer = 0;
    let round = 0;
    async function shoot(sceneName: string) {
      try {
        const shot: any = await client!.call('GetSourceScreenshot', { sourceName: sceneName, imageFormat: 'jpg', imageWidth: 400, imageCompressionQuality: 60 });
        if (!cancelled) setPreviews(all => ({ ...all, [sceneName]: String(shot.imageData) }));
      } catch {
        // No picture for this scene; its card falls back to a pattern.
      }
    }
    async function loop() {
      if (!document.hidden) {
        const others = round % 12 === 0 ? scenes.filter(name => name !== currentScene) : [];
        for (const name of [currentScene, ...others]) {
          if (cancelled) return;
          if (name) await shoot(name);
        }
        round += 1;
      }
      if (!cancelled) timer = window.setTimeout(() => void loop(), 3000);
    }
    void loop();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [client, showPreviews, currentScene, scenes.join('\n')]);

  /** Real levels arrive about 20 times a second, so they go straight to the meter and skip React. */
  function watchLevel(inputName: string, listener: (peak: number) => void) {
    const set = meters.current.get(inputName) ?? new Set();
    set.add(listener);
    meters.current.set(inputName, set);
    return () => { set.delete(listener); };
  }

  function subscribe(next: ObsClient) {
    const current = () => active.current === next;
    const on = (event: string, handler: (data: any) => void) => (next as any).on(event, (data: any) => { if (current()) handler(data); });
    const reloadItems = async () => setSceneItems(await fetchSceneItems(next, (await fetchScenes(next)).names));
    const reloadScenes = async () => {
      const list = await fetchScenes(next);
      setScenes(list.names);
      setCurrentScene(list.current);
      setSceneItems(await fetchSceneItems(next, list.names));
    };
    const reloadAudio = async () => setAudio(await fetchAudioSources(next));
    const quietly = (work: () => Promise<void>) => () => void work().catch(() => { if (current()) notifyRef.current('Could not refresh from OBS', 'error'); });

    on('CurrentProgramSceneChanged', d => setCurrentScene(String(d.sceneName ?? '')));
    on('StreamStateChanged', d => {
      const output = String(d.outputState ?? '');
      if (output.endsWith('_STARTING')) return setPhase('starting');
      if (output.endsWith('_STOPPING')) return setPhase('stopping');
      if (d.outputActive) return setPhase('live');
      if (output.endsWith('_RECONNECTING')) return;
      if (phaseRef.current === 'starting') notifyRef.current('OBS could not start the stream. Check your stream key in OBS, under Settings, Stream.', 'error');
      setPhase('idle');
    });
    on('RecordStateChanged', d => setRecording(Boolean(d.outputActive)));
    on('ReplayBufferStateChanged', d => setReplayActive(Boolean(d.outputActive)));
    on('SceneItemEnableStateChanged', d => setSceneItems(items => items.map(item => item.sceneName === d.sceneName && item.sceneItemId === d.sceneItemId ? { ...item, enabled: Boolean(d.sceneItemEnabled) } : item)));
    on('SceneItemLockStateChanged', d => setSceneItems(items => items.map(item => item.sceneName === d.sceneName && item.sceneItemId === d.sceneItemId ? { ...item, locked: Boolean(d.sceneItemLocked) } : item)));
    on('InputVolumeMeters', d => {
      for (const input of (d.inputs ?? []) as any[]) {
        const listeners = meters.current.get(String(input.inputName));
        if (!listeners?.size) continue;
        // Each channel is [magnitude, peak, input peak].
        const peak = Math.max(0, ...(input.inputLevelsMul as number[][]).map(channel => Number(channel[1]) || 0));
        listeners.forEach(listener => listener(peak));
      }
    });
    on('SceneListChanged', quietly(reloadScenes));
    on('SceneItemCreated', quietly(reloadItems));
    on('SceneItemRemoved', quietly(reloadItems));
    on('SceneItemListReindexed', quietly(reloadItems));
    on('InputCreated', quietly(reloadAudio));
    on('InputRemoved', quietly(reloadAudio));
    on('InputNameChanged', quietly(async () => { await reloadAudio(); await reloadItems(); }));
    on('InputMuteStateChanged', d => setAudio(list => list.map(source => source.inputName === d.inputName ? { ...source, muted: Boolean(d.inputMuted) } : source)));
    // While a slider is being dragged here, OBS echoes older values; the slider wins.
    on('InputVolumeChanged', d => Date.now() - (touched.current.get(String(d.inputName)) ?? 0) < 700 || setAudio(list => list.map(source => source.inputName === d.inputName ? { ...source, volumeMul: Number(d.inputVolumeMul) || 0, volumeDb: Number.isFinite(Number(d.inputVolumeDb)) ? Number(d.inputVolumeDb) : -100 } : source)));
    on('ConnectionClosed', () => {
      active.current = null;
      reset();
      setState('disconnected');
      notifyRef.current(remoteRef.current ? 'Lost the connection to your computer' : 'OBS closed the connection', 'error');
    });
  }

  async function connect(): Promise<boolean> {
    if (state === 'connecting') return false;
    const previous = active.current;
    active.current = null;
    if (previous) {
      await previous.disconnect().catch(() => undefined);
      reset();
    }
    setState('connecting');
    setError('');
    const address = host.trim();
    const next = new OBSWebSocket();
    let timer = 0;
    try {
      const attempt = next.connect(address, password || undefined, { rpcVersion: 1, eventSubscriptions: EventSubscription.All | EventSubscription.InputVolumeMeters });
      attempt.catch(() => undefined);
      await Promise.race([attempt, new Promise((_, reject) => { timer = window.setTimeout(() => reject(new Error('timeout')), CONNECT_TIMEOUT_MS); })]);
      await adopt(next);
      localStorage.setItem('streamline-obs-host', address);
      localStorage.setItem('streamline-obs-reconnect', 'true');
      setHost(address);
      setPassword('');
      setWasConnected(true);
      setRemote(false);
      return true;
    } catch (cause) {
      void next.disconnect().catch(() => undefined);
      setError(explainConnectError(cause, address));
      setState('error');
      return false;
    } finally {
      window.clearTimeout(timer);
    }
  }

  /** Reads everything OBS has, then makes this the connection the app uses. */
  async function adopt(next: ObsClient) {
    const [list, stream, record] = await Promise.all([fetchScenes(next), next.call('GetStreamStatus'), next.call('GetRecordStatus')]);
    let replay = false;
    try {
      replay = Boolean((await next.call('GetReplayBufferStatus')).outputActive);
    } catch {
      // The replay buffer can be turned off in OBS.
    }
    const [items, sources] = await Promise.all([fetchSceneItems(next, list.names), fetchAudioSources(next)]);
    active.current = next;
    subscribe(next);
    setScenes(list.names);
    setCurrentScene(list.current);
    setSceneItems(items);
    setAudio(sources);
    setPhase(stream.outputActive ? 'live' : 'idle');
    setRecording(Boolean(record.outputActive));
    setReplayActive(replay);
    setClient(next);
    setJustConnected(true);
    setState('connected');
  }

  /** Controls the OBS on another computer, through that computer. */
  async function attachRemote(next: ObsClient): Promise<boolean> {
    if (state === 'connecting' || active.current) return false;
    setState('connecting');
    setError('');
    setRemote(true);
    try {
      await adopt(next);
      return true;
    } catch (cause) {
      void next.disconnect();
      setRemote(false);
      setError(messageOf(cause, 'Your computer did not answer.'));
      setState('error');
      return false;
    }
  }

  async function disconnect() {
    const current = active.current;
    active.current = null;
    if (!remote) {
      localStorage.removeItem('streamline-obs-reconnect');
      setWasConnected(false);
    }
    reset();
    setState('disconnected');
    await current?.disconnect().catch(() => undefined);
    notify('OBS disconnected');
  }

  /** Runs one OBS command, tracking it by key so its control can show progress or failure. */
  async function run(key: string, work: (obs: ObsClient) => Promise<unknown>, fallback: string) {
    if (!client) {
      notify('Connect OBS first', 'error');
      return false;
    }
    if (pending.includes(key)) return false;
    setPending(list => [...list, key]);
    try {
      await work(client);
      return true;
    } catch (cause) {
      setFailed({ key, id: Date.now() });
      notify(messageOf(cause, fallback), 'error');
      return false;
    } finally {
      setPending(list => list.filter(item => item !== key));
    }
  }

  const startStream = () => run('stream', obs => obs.call('StartStream'), 'OBS could not start the stream');
  const stopStream = () => run('stream', obs => obs.call('StopStream'), 'OBS could not end the stream');
  const toggleRecording = () => run('record', obs => obs.call(recording ? 'StopRecord' : 'StartRecord'), 'OBS could not change recording');
  const toggleReplay = () => run('replay', obs => obs.call(replayActive ? 'StopReplayBuffer' : 'StartReplayBuffer'), 'OBS could not change the replay buffer');
  const switchScene = (sceneName: string) => run(`scene:${sceneName}`, obs => obs.call('SetCurrentProgramScene', { sceneName }), `Could not switch to ${sceneName}`);
  async function saveReplay() {
    if (await run('save', obs => obs.call('SaveReplayBuffer'), 'OBS could not save the replay')) setReplaySaved(true);
  }
  const toggleMute = (source: AudioSource) => run(`audio:${source.inputName}`, obs => obs.call('SetInputMute', { inputName: source.inputName, inputMuted: !source.muted }), `Could not change ${source.inputName}`);
  const toggleVisible = (item: SceneItem) => run(`show:${itemKey(item)}`, obs => obs.call('SetSceneItemEnabled', { sceneName: item.sceneName, sceneItemId: item.sceneItemId, sceneItemEnabled: !item.enabled }), `Could not change ${item.sourceName}`);
  const toggleLock = (item: SceneItem) => run(`lock:${itemKey(item)}`, obs => obs.call('SetSceneItemLocked', { sceneName: item.sceneName, sceneItemId: item.sceneItemId, sceneItemLocked: !item.locked }), `Could not change ${item.sourceName}`);

  /** Sends one volume at a time per source, always ending on the newest, so dragging stays smooth over a network. */
  async function setVolume(source: AudioSource, value: number) {
    if (!client) return;
    const name = source.inputName;
    const volumeMul = Math.max(0, Math.min(2, value));
    const volumeDb = volumeMul > 0 ? 20 * Math.log10(volumeMul) : -100;
    setAudio(list => list.map(item => item.inputName === name ? { ...item, volumeMul, volumeDb } : item));
    touched.current.set(name, Date.now());
    const busy = nextVolume.current.has(name);
    nextVolume.current.set(name, volumeMul);
    if (busy) return;
    try {
      let sent: number | undefined;
      while (sent !== nextVolume.current.get(name)) {
        sent = nextVolume.current.get(name)!;
        await client.call('SetInputVolume', { inputName: name, inputVolumeMul: sent });
      }
    } catch (cause) {
      notify(messageOf(cause, `Could not change ${name}`), 'error');
      fetchAudioSources(client).then(setAudio, () => undefined);
    } finally {
      nextVolume.current.delete(name);
      touched.current.set(name, Date.now());
    }
  }

  const refresh = () => run('refresh', async obs => {
    const list = await fetchScenes(obs);
    const [items, sources] = await Promise.all([fetchSceneItems(obs, list.names), fetchAudioSources(obs)]);
    setScenes(list.names);
    setCurrentScene(list.current);
    setSceneItems(items);
    setAudio(sources);
  }, 'Could not refresh from OBS');

  return {
    state, connected: state === 'connected', client, remote, attachRemote, host, setHost, password, setPassword, error, wasConnected, justConnected,
    phase, live: phase === 'live' || phase === 'stopping', recording, replayActive, replaySaved,
    scenes, currentScene, previews, watchLevel, sceneItems, currentItems: sceneItems.filter(item => item.sceneName === currentScene), audio, stats,
    pending, failed, isPending: (key: string) => pending.includes(key),
    connect, disconnect, refresh, startStream, stopStream, toggleRecording, toggleReplay, saveReplay, switchScene, toggleMute, setVolume, toggleVisible, toggleLock,
  };
}

export type Obs = ReturnType<typeof useObs>;
