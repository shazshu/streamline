import { API_URL, api, json } from './api';

export type Role = 'host' | 'remote';
type Listener = (data: any) => void;

/** What the app needs from OBS, whether it is on this computer or reached through another one. */
export type ObsClient = {
  call: (type: any, data?: any) => Promise<any>;
  on: (event: any, listener: Listener) => unknown;
  off: (event: any, listener: Listener) => unknown;
  disconnect: () => Promise<void>;
};

const PING_MS = 25_000;
const SILENT_MS = 100_000;

/** One connection to the account's relay. Reconnects by itself until it is closed. */
export class RelaySocket {
  private socket: WebSocket | null = null;
  private stopped = false;
  private attempts = 0;
  private retry = 0;
  private lastHeard = 0;
  private heartbeat: number;

  constructor(private role: Role, private onMessage: (message: any) => void, private onOpen: (open: boolean) => void) {
    this.heartbeat = window.setInterval(() => this.check(), PING_MS);
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    void this.open();
  }

  /** Tablets drop connections while asleep, so check as soon as the page is seen again. */
  private wake = () => {
    if (document.hidden || this.stopped) return;
    if (this.socket?.readyState === WebSocket.OPEN) {
      const asked = Date.now();
      this.socket.send('ping');
      window.setTimeout(() => { if (this.lastHeard < asked) this.drop(); }, 3000);
    } else {
      this.attempts = 0;
      window.clearTimeout(this.retry);
      void this.open();
    }
  };

  private check() {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    if (Date.now() - this.lastHeard > SILENT_MS) this.drop();
    else this.socket.send('ping');
  }

  private opening = false;
  private async open() {
    if (this.stopped || this.opening || this.socket) return;
    this.opening = true;
    try {
      const { data } = await api<{ data: { ticket: string } }>('/api/v1/remote/ticket', 'Could not reach STREAMLINE.', json({ role: this.role }));
      if (this.stopped) return;
      const socket = new WebSocket(`${API_URL.replace(/^http/, 'ws')}/api/v1/remote/socket`, ['streamline', data.ticket]);
      this.socket = socket;
      socket.onopen = () => { this.attempts = 0; this.lastHeard = Date.now(); this.onOpen(true); };
      socket.onmessage = event => {
        this.lastHeard = Date.now();
        if (event.data === 'pong') return;
        try { this.onMessage(JSON.parse(event.data)); } catch { /* Ignore anything unreadable. */ }
      };
      socket.onclose = () => { if (this.socket === socket) this.drop(); };
    } catch {
      this.schedule();
    } finally {
      this.opening = false;
    }
  }

  private drop() {
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onclose = socket.onmessage = socket.onopen = null;
      socket.close();
      this.onOpen(false);
    }
    this.schedule();
  }

  private schedule() {
    if (this.stopped) return;
    window.clearTimeout(this.retry);
    const wait = Math.min(15_000, 600 * 2 ** this.attempts) * (0.8 + Math.random() * 0.4);
    this.attempts += 1;
    this.retry = window.setTimeout(() => void this.open(), wait);
  }

  send(message: unknown) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  close() {
    this.stopped = true;
    window.clearTimeout(this.retry);
    window.clearInterval(this.heartbeat);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    const socket = this.socket;
    this.socket = null;
    if (socket) { socket.onclose = socket.onmessage = socket.onopen = null; socket.close(1000); }
  }
}

/** Behaves like a local OBS connection, but every call travels to the computer and back. */
export class RemoteObs implements ObsClient {
  private waiting = new Map<string, { resolve: (value: any) => void; reject: (error: Error) => void; timer: number }>();
  private listeners = new Map<string, Set<Listener>>();
  private count = 0;
  private closed = false;

  constructor(private relay: RelaySocket, readonly hostId: string) {}

  call = (type: string, data?: unknown) => new Promise<any>((resolve, reject) => {
    const id = `${this.hostId.slice(0, 8)}-${++this.count}`;
    if (this.closed || !this.relay.send({ t: 'req', id, type, data })) { reject(new Error('Your computer is not connected.')); return; }
    const timer = window.setTimeout(() => { this.waiting.delete(id); reject(new Error('Your computer did not answer. Check that STREAMLINE is still open there.')); }, 10_000);
    this.waiting.set(id, { resolve, reject, timer });
  });

  on = (event: string, listener: Listener) => {
    const set = this.listeners.get(event) ?? new Set();
    set.add(listener);
    this.listeners.set(event, set);
  };
  off = (event: string, listener: Listener) => { this.listeners.get(event)?.delete(listener); };

  receive(message: any) {
    if (message.t === 'evt') this.emit(String(message.name), message.data ?? {});
    if (message.t !== 'res') return;
    const call = this.waiting.get(message.id);
    if (!call) return;
    this.waiting.delete(message.id);
    window.clearTimeout(call.timer);
    if (message.ok) call.resolve(message.data ?? {});
    else call.reject(new Error(String(message.error || 'OBS could not do that.')));
  }

  private emit(event: string, data: any) { this.listeners.get(event)?.forEach(listener => listener(data)); }

  /** The computer went away: fail what was waiting and tell the app. */
  lost() {
    if (this.closed) return;
    this.closed = true;
    this.waiting.forEach(call => { window.clearTimeout(call.timer); call.reject(new Error('Your computer disconnected.')); });
    this.waiting.clear();
    this.emit('ConnectionClosed', {});
  }

  disconnect = async () => {
    this.closed = true;
    this.waiting.forEach(call => { window.clearTimeout(call.timer); call.reject(new Error('Disconnected.')); });
    this.waiting.clear();
  };
}

/** The only OBS requests another device may make. Nothing that reads files or changes OBS settings. */
const allowed = new Set([
  'GetSceneList', 'GetSceneItemList', 'GetSceneItemEnabled', 'GetSceneItemLocked', 'GetInputList', 'GetInputMute', 'GetInputVolume',
  'GetStreamStatus', 'GetRecordStatus', 'GetReplayBufferStatus', 'GetStats', 'GetSourceScreenshot',
  'StartStream', 'StopStream', 'StartRecord', 'StopRecord', 'StartReplayBuffer', 'StopReplayBuffer', 'SaveReplayBuffer',
  'SetCurrentProgramScene', 'SetInputMute', 'SetInputVolume', 'SetSceneItemEnabled', 'SetSceneItemLocked',
]);
const forwarded = [
  'CurrentProgramSceneChanged', 'StreamStateChanged', 'RecordStateChanged', 'ReplayBufferStateChanged',
  'SceneItemEnableStateChanged', 'SceneItemLockStateChanged', 'SceneListChanged', 'SceneItemCreated', 'SceneItemRemoved', 'SceneItemListReindexed',
  'InputCreated', 'InputRemoved', 'InputNameChanged', 'InputMuteStateChanged', 'InputVolumeChanged',
];
const LEVELS_MS = 250;

/** Shares this computer's OBS connection with the account's other devices. */
export function shareObs(obs: ObsClient, onStatus: (status: { open: boolean; active: boolean; remotes: number }) => void) {
  let status = { open: false, active: false, remotes: 0 };
  const update = (next: Partial<typeof status>) => { status = { ...status, ...next }; onStatus(status); };

  const relay = new RelaySocket('host', message => {
    if (message.t === 'status') update({ active: Boolean(message.active), remotes: Number(message.remotes) || 0 });
    if (message.t !== 'req') return;
    const reply = (body: object) => relay.send({ t: 'res', to: message.from, id: message.id, ...body });
    if (!allowed.has(message.type)) { reply({ ok: false, error: 'That is not available from another device.' }); return; }
    obs.call(message.type, message.data).then(
      data => reply({ ok: true, data }),
      cause => reply({ ok: false, error: cause instanceof Error ? cause.message : 'OBS could not do that.' }),
    );
  }, open => update(open ? { open } : { open, active: false, remotes: 0 }));

  const handlers = forwarded.map(name => {
    const handler = (data: any) => { if (status.active && status.remotes) relay.send({ t: 'evt', name, data }); };
    obs.on(name, handler);
    return [name, handler] as const;
  });

  // OBS reports levels about 20 times a second. Other devices get four, and only while something is audible.
  let peaks: Record<string, number> = {};
  let sentAt = 0;
  let sounding = new Set<string>();
  const onLevels = (data: any) => {
    if (!status.active || !status.remotes) return;
    for (const input of (data.inputs ?? []) as any[]) {
      const peak = Math.max(0, ...(input.inputLevelsMul as number[][]).map(channel => Number(channel[1]) || 0));
      peaks[input.inputName] = Math.max(peaks[input.inputName] ?? 0, peak);
    }
    if (Date.now() - sentAt < LEVELS_MS) return;
    sentAt = Date.now();
    const loud = Object.entries(peaks).filter(([name, peak]) => peak > 0.001 || sounding.has(name));
    if (loud.length) relay.send({ t: 'evt', name: 'InputVolumeMeters', data: { inputs: loud.map(([inputName, peak]) => ({ inputName, inputLevelsMul: [[0, Math.round(peak * 1000) / 1000, 0]] })) } });
    sounding = new Set(loud.filter(([, peak]) => peak > 0.001).map(([name]) => name));
    peaks = {};
  };
  obs.on('InputVolumeMeters', onLevels);

  return () => {
    handlers.forEach(([name, handler]) => obs.off(name, handler));
    obs.off('InputVolumeMeters', onLevels);
    relay.close();
  };
}
