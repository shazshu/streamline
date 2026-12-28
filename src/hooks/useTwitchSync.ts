import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../lib/api';
import type { Plan } from '../lib/plan';
import type { Account, SavedChannel } from './useAccount';

export type Sync = { state: 'idle' | 'saving' | 'saved' | 'error' | 'permission'; saved: SavedChannel | null; error: string };
const idle: Sync = { state: 'idle', saved: null, error: '' };
const PREF = 'streamline-twitch-auto';

const SENT = 'streamline-twitch-sent';
type Sent = { key: string; saved: SavedChannel | null };
function loadSent(): Sent {
  try {
    const sent = JSON.parse(sessionStorage.getItem(SENT) || 'null');
    return typeof sent?.key === 'string' ? sent : { key: '', saved: null };
  } catch {
    return { key: '', saved: null };
  }
}

/**
 * Sends the stream package to Twitch after it is generated or another title is picked.
 * A refresh never resends, and a package only sends itself to the workspace it was written in.
 */
export function useTwitchSync(account: Account, plan: Plan | null) {
  const [auto, setAuto] = useState(() => localStorage.getItem(PREF) !== 'off');
  const [sent, setSent] = useState<Sent>(loadSent);
  const [sync, setSync] = useState<Sync>(() => (sent.saved ? { state: 'saved', saved: sent.saved, error: '' } : idle));
  const latest = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const ready = account.twitchStatus === 'connected' && account.canEditChannel && Boolean(account.workspaceId);
  const key = plan && account.workspaceId ? `${account.workspaceId}:${plan.id}:${plan.chosen}` : '';
  const due = Boolean(plan) && auto && ready && plan!.workspace === account.workspaceId && sent.key !== key;

  function remember(next: Sent) {
    setSent(next);
    sessionStorage.setItem(SENT, JSON.stringify(next));
  }

  function send() {
    if (!plan || !ready) return;
    const ticket = ++latest.current;
    remember({ key, saved: null });
    setSync({ state: 'saving', saved: null, error: '' });
    // One at a time, and only the newest: an older title can never land last.
    queue.current = queue.current.then(async () => {
      if (ticket !== latest.current) return;
      try {
        const saved = await account.saveChannel({ title: plan.titles[plan.chosen], category: plan.category, tags: plan.tags });
        if (ticket !== latest.current) return;
        remember({ key, saved });
        setSync({ state: 'saved', saved, error: '' });
      } catch (cause) {
        if (ticket !== latest.current) return;
        const permission = cause instanceof ApiError && cause.code === 'TWITCH_PERMISSION_REQUIRED';
        setSync({ state: permission ? 'permission' : 'error', saved: null, error: cause instanceof Error ? cause.message : 'Could not update Twitch.' });
      }
    });
  }

  useEffect(() => {
    if (!due) return;
    // A short pause, so stepping through the titles sends only the one you settle on.
    const timer = window.setTimeout(send, 500);
    return () => window.clearTimeout(timer);
  }, [due, key]);

  const current = sent.key === key && key !== '';
  return {
    ...sync, state: due ? 'saving' as const : current ? sync.state : 'idle' as const,
    auto, ready, inStep: current && sync.state === 'saved', send,
    setAuto: (value: boolean) => { setAuto(value); localStorage.setItem(PREF, value ? 'on' : 'off'); },
  };
}
export type TwitchSync = ReturnType<typeof useTwitchSync>;
