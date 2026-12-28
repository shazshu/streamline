import { useEffect, useRef, useState } from 'react';
import { RelaySocket, RemoteObs, shareObs } from '../lib/relay';
import type { Notify } from '../types';
import type { Obs } from './useObs';

/** Phones and tablets cannot run OBS, so they always look for a computer. iPads report themselves as Macs. */
export const isHandheld = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

const PREF = 'streamline-share-obs';

export function useRemote(obs: Obs, userId: string | undefined, notify: Notify) {
  const [sharing, setSharing] = useState(() => localStorage.getItem(PREF) !== 'off');
  const [share, setShare] = useState({ open: false, active: false, remotes: 0 });
  const [online, setOnline] = useState(false);
  const [hostId, setHostId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const relay = useRef<RelaySocket | null>(null);
  const remote = useRef<RemoteObs | null>(null);
  const obsRef = useRef(obs);
  obsRef.current = obs;

  const localClient = obs.connected && !obs.remote ? obs.client : null;

  // This computer has OBS: share it.
  useEffect(() => {
    if (!localClient || !userId || !sharing) return;
    let known = 0;
    const stop = shareObs(localClient, status => {
      setShare(status);
      if (status.remotes > known) notify('Another device can now control OBS');
      known = status.open ? status.remotes : known;
    });
    return () => { stop(); setShare({ open: false, active: false, remotes: 0 }); };
  }, [localClient, userId, sharing]);

  // This device has no OBS: watch for a computer that does.
  const watching = Boolean(userId) && !localClient;
  useEffect(() => {
    if (!watching) return;
    const socket = new RelaySocket('remote', message => {
      if (message.t !== 'status') { remote.current?.receive(message); return; }
      const next = typeof message.host === 'string' ? message.host : null;
      if (remote.current && remote.current.hostId !== next) { const old = remote.current; remote.current = null; old.lost(); }
      setHostId(next);
    }, open => {
      setOnline(open);
      if (!open) { const old = remote.current; remote.current = null; old?.lost(); setHostId(null); }
    });
    relay.current = socket;
    return () => {
      socket.close();
      relay.current = null;
      const old = remote.current;
      remote.current = null;
      old?.lost();
      setOnline(false);
      setHostId(null);
    };
  }, [watching, userId]);

  async function control() {
    if (!relay.current || !hostId || remote.current) return;
    setPaused(false);
    const client = new RemoteObs(relay.current, hostId);
    remote.current = client;
    if (!(await obsRef.current.attachRemote(client)) && remote.current === client) remote.current = null;
  }

  // A phone or tablet joins by itself, and again after waking up. A failed try repeats.
  const idle = obs.state === 'disconnected' || obs.state === 'error';
  useEffect(() => {
    if (!isHandheld || paused || !hostId || !idle) return;
    const timer = window.setTimeout(() => void control(), obs.state === 'error' ? 4000 : 0);
    return () => window.clearTimeout(timer);
  }, [hostId, paused, obs.state]);

  // Keep the control surface awake while it is in use.
  useEffect(() => {
    if (!obs.remote || !obs.connected || !isHandheld || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let ended = false;
    const hold = () => { if (!document.hidden) navigator.wakeLock.request('screen').then(value => { if (ended) void value.release(); else lock = value; }).catch(() => undefined); };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { ended = true; document.removeEventListener('visibilitychange', hold); void lock?.release().catch(() => undefined); };
  }, [obs.remote, obs.connected]);

  return {
    sharing, setSharing: (value: boolean) => { setSharing(value); localStorage.setItem(PREF, value ? 'on' : 'off'); },
    share, online, hostReady: Boolean(hostId), control,
    leave: () => { setPaused(true); remote.current = null; void obs.disconnect(); },
  };
}
export type Remote = ReturnType<typeof useRemote>;
