import { useEffect, useRef, useState } from 'react';
import { api, json } from '../lib/api';
import type { AuthStatus, AuthUser, Notify, TwitchConnection, TwitchLiveData, TwitchLiveStatus, TwitchStatus, Workspace } from '../types';

const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

export type SavedChannel = { title: string; category: string | null; categoryFound: boolean | null; tags: string[]; updatedAt: string };

export function useAccount(notify: Notify, watchTwitch: boolean) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [workspaceError, setWorkspaceError] = useState('');
  const [twitchStatus, setTwitchStatus] = useState<TwitchStatus>('loading');
  const [twitch, setTwitch] = useState<TwitchConnection | null>(null);
  const [twitchBusy, setTwitchBusy] = useState(false);
  const [twitchError, setTwitchError] = useState('');
  const [channel, setChannel] = useState<TwitchLiveData | null>(null);
  const [channelStatus, setChannelStatus] = useState<TwitchLiveStatus>('idle');
  const [channelError, setChannelError] = useState('');
  const [channelRefreshing, setChannelRefreshing] = useState(false);
  const activeWorkspace = useRef('');
  activeWorkspace.current = workspaceId;

  const signedIn = status === 'authenticated';
  const workspaceHeader = (id: string): Record<string, string> => (id ? { 'X-Workspace-Id': id } : {});

  async function readSession(): Promise<AuthUser | null> {
    const data = await api<{ user?: AuthUser } | null>('/api/auth/get-session', 'Could not check your session.');
    return data?.user ?? null;
  }

  useEffect(() => {
    let current = true;
    readSession()
      .then(found => { if (current) { setUser(found); setStatus(found ? 'authenticated' : 'guest'); } })
      .catch(() => { if (current) { setUser(null); setStatus('guest'); } });
    return () => { current = false; };
  }, []);

  async function loadTwitch(id = workspaceId) {
    setTwitchStatus('loading');
    setTwitchError('');
    try {
      const result = await api('/api/v1/integrations/twitch/status', 'Could not check Twitch.', { headers: workspaceHeader(id) });
      if (activeWorkspace.current && id !== activeWorkspace.current) return;
      const account = result?.data?.connected ? (result.data.account as TwitchConnection | null) : null;
      setTwitch(account);
      setTwitchStatus(account ? 'connected' : 'disconnected');
    } catch (error) {
      setTwitch(null);
      setTwitchStatus('error');
      setTwitchError(messageOf(error, 'Could not check Twitch.'));
    }
  }

  async function loadWorkspaces(preferred?: string) {
    setWorkspaceError('');
    try {
      const result = await api('/api/v1/workspaces', 'Could not load workspaces.');
      const list = (result?.data?.workspaces ?? []) as Workspace[];
      setWorkspaces(list);
      const saved = preferred || localStorage.getItem('streamline-active-workspace');
      const next = list.find(item => item.id === saved) || list[0];
      if (next) activate(next.id);
      else {
        setWorkspaceId('');
        setTwitchStatus('disconnected');
      }
    } catch (error) {
      setWorkspaceError(messageOf(error, 'Could not load workspaces.'));
      setTwitchStatus('error');
      setTwitchError(messageOf(error, 'Could not load workspaces.'));
    }
  }

  function activate(id: string) {
    activeWorkspace.current = id;
    setWorkspaceId(id);
    localStorage.setItem('streamline-active-workspace', id);
    setTwitch(null);
    setChannel(null);
    setChannelStatus('idle');
    void loadTwitch(id);
  }

  async function createWorkspace(name: string) {
    const result = await api('/api/v1/workspaces', 'Could not create the workspace.', json({ name }));
    await loadWorkspaces((result?.data?.workspace as Workspace | undefined)?.id);
    notify('Workspace created');
  }

  useEffect(() => {
    if (signedIn) {
      void loadWorkspaces();
      return;
    }
    setWorkspaces([]);
    setWorkspaceId('');
    setTwitch(null);
    setTwitchError('');
    setChannel(null);
    setChannelStatus('idle');
    setTwitchStatus(status === 'guest' ? 'disconnected' : 'loading');
  }, [status]);

  async function signIn(email: string, password: string) {
    await api('/api/auth/sign-in/email', 'Could not sign you in. Check your email and password.', json({ email, password }));
    const found = await readSession();
    if (!found) throw new Error('You signed in, but this browser did not keep the session. Allow cookies for this site and try again.');
    setUser(found);
    setStatus('authenticated');
    notify(`Signed in as ${found.name}`);
  }

  /** Returns false when the account exists but still needs a manual sign-in. */
  async function signUp(name: string, email: string, password: string) {
    await api('/api/auth/sign-up/email', 'Could not create your account.', json({ name, email, password }));
    const found = await readSession().catch(() => null);
    if (!found) return false;
    setUser(found);
    setStatus('authenticated');
    notify('Account created');
    return true;
  }

  /** Saves a new username, picture, or both. A null picture removes it. */
  async function updateProfile(changes: { name?: string; image?: string | null }) {
    await api('/api/auth/update-user', 'Could not save your profile.', json(changes));
    setUser(current => (current ? { ...current, ...changes } : current));
    notify('Profile saved');
  }

  async function signOut() {
    try {
      await api('/api/auth/sign-out', 'Could not sign you out.', json({}));
      setUser(null);
      setStatus('guest');
      notify('Signed out');
    } catch (error) {
      notify(messageOf(error, 'Could not sign you out.'), 'error');
    }
  }

  async function connectTwitch() {
    if (twitchBusy) return;
    setTwitchBusy(true);
    setTwitchError('');
    try {
      const result = await api(`/api/v1/integrations/twitch/connect?workspaceId=${encodeURIComponent(workspaceId)}`, 'Could not start the Twitch connection.', { headers: { Accept: 'application/json' } });
      if (!result?.data?.authorizationUrl) throw new Error('Twitch did not return a sign-in page. Try again.');
      window.location.assign(result.data.authorizationUrl);
    } catch (error) {
      setTwitchError(messageOf(error, 'Could not connect to Twitch.'));
      setTwitchBusy(false);
    }
  }

  /** Sends the stream title, category and tags to Twitch and returns what Twitch saved. */
  async function saveChannel(info: { title: string; category: string; tags: string[] }) {
    const result = await api<{ data: SavedChannel }>('/api/v1/integrations/twitch/channel', 'Could not update Twitch.', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', ...workspaceHeader(workspaceId) }, body: JSON.stringify(info),
    });
    return result.data;
  }

  async function disconnectTwitch() {
    if (twitchBusy) return;
    setTwitchBusy(true);
    setTwitchError('');
    try {
      await api('/api/v1/integrations/twitch/disconnect', 'Could not disconnect Twitch.', { method: 'POST', headers: workspaceHeader(workspaceId) });
      setTwitch(null);
      setChannel(null);
      setTwitchStatus('disconnected');
      notify('Twitch disconnected');
    } catch (error) {
      setTwitchError(messageOf(error, 'Could not disconnect Twitch.'));
    } finally {
      setTwitchBusy(false);
    }
  }

  async function loadChannel(showLoading = true) {
    if (!signedIn || twitchStatus !== 'connected') return;
    const id = workspaceId;
    if (showLoading) setChannelStatus('loading');
    setChannelError('');
    setChannelRefreshing(true);
    try {
      const result = await api('/api/v1/integrations/twitch/live', 'Could not load your Twitch channel.', { headers: { Accept: 'application/json', ...workspaceHeader(id) } });
      if (!result?.data?.channel || !result?.data?.stream) throw new Error('Twitch sent an incomplete answer. Try again.');
      if (activeWorkspace.current !== id) return;
      setChannel(result.data as TwitchLiveData);
      setChannelStatus('loaded');
    } catch (error) {
      setChannelError(messageOf(error, 'Could not load your Twitch channel.'));
      setChannelStatus('error');
    } finally {
      setChannelRefreshing(false);
    }
  }

  useEffect(() => {
    if (!watchTwitch || !signedIn || twitchStatus !== 'connected') return;
    void loadChannel();
    const timer = window.setInterval(() => void loadChannel(false), 60_000);
    return () => window.clearInterval(timer);
  }, [watchTwitch, status, twitchStatus]);

  return {
    status, signedIn, user, workspaces, workspaceId, workspace: workspaces.find(item => item.id === workspaceId), workspaceError,
    selectWorkspace: (id: string) => { if (id !== workspaceId) activate(id); }, createWorkspace, reloadWorkspaces: () => loadWorkspaces(),
    signIn, signUp, signOut, updateProfile,
    twitchStatus, twitch, twitchBusy, twitchError, loadTwitch: () => loadTwitch(), connectTwitch, saveChannel, canEditChannel: Boolean(twitch?.scopes.includes('channel:manage:broadcast')), disconnectTwitch,
    channel, channelStatus, channelError, channelRefreshing, loadChannel: () => loadChannel(),
  };
}

export type Account = ReturnType<typeof useAccount>;
