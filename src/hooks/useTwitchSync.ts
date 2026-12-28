import { useRef, useState } from 'react';
import { ApiError } from '../lib/api';
import type { Plan } from '../lib/plan';
import type { Account, SavedChannel } from './useAccount';

export type Sync = { state: 'idle' | 'saving' | 'saved' | 'error' | 'permission'; saved: SavedChannel | null; error: string };
const idle: Sync = { state: 'idle', saved: null, error: '' };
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

/** Sends the stream package to Twitch, only when asked. Remembers what was sent, so a refresh still shows it. */
export function useTwitchSync(account: Account, plan: Plan | null) {
  const [sent, setSent] = useState<Sent>(loadSent);
  const [sync, setSync] = useState<Sync>(() => (sent.saved ? { state: 'saved', saved: sent.saved, error: '' } : idle));
  const busy = useRef(false);
  const ready = account.twitchStatus === 'connected' && account.canEditChannel && Boolean(account.workspaceId);
  const key = plan && account.workspaceId ? `${account.workspaceId}:${plan.id}:${plan.titles[plan.chosen]}` : '';

  function remember(next: Sent) {
    setSent(next);
    sessionStorage.setItem(SENT, JSON.stringify(next));
  }

  async function send() {
    if (!plan?.titles[plan.chosen].trim() || !ready || busy.current) return;
    busy.current = true;
    remember({ key, saved: null });
    setSync({ state: 'saving', saved: null, error: '' });
    try {
      const saved = await account.saveChannel({ title: plan.titles[plan.chosen].trim(), category: plan.category, tags: plan.tags });
      remember({ key, saved });
      setSync({ state: 'saved', saved, error: '' });
    } catch (cause) {
      const permission = cause instanceof ApiError && cause.code === 'TWITCH_PERMISSION_REQUIRED';
      setSync({ state: permission ? 'permission' : 'error', saved: null, error: cause instanceof Error ? cause.message : 'Could not update Twitch.' });
    } finally {
      busy.current = false;
    }
  }

  // An answer belongs to the exact package that was sent. Anything newer is not on Twitch yet.
  const current = sent.key === key && key !== '';
  return { ...sync, state: sync.state === 'saving' || current ? sync.state : 'idle' as const, inStep: current && sync.state === 'saved', send: () => void send() };
}
export type TwitchSync = ReturnType<typeof useTwitchSync>;
