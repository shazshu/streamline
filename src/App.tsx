
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import OBSWebSocket from 'obs-websocket-js';
import {
  Activity, AudioLines, Bell, Bot, Check, ChevronDown, CircleHelp, Clapperboard, Eye, EyeOff, Lock, Unlock,
  Command, Copy, ExternalLink, Gamepad2, Gauge, LayoutDashboard, Link2, Menu,
  MessageSquare, Monitor, Radio, RefreshCw, Settings, ShieldCheck, Sparkles,
  Square, Sun, Moon, Tags, Twitch, Unplug, Video, WandSparkles, Wifi, X, Zap, Volume2, VolumeX, Repeat2, Save,
  LogIn, LogOut, UserRound, UserPlus
} from 'lucide-react';

type Page = 'overview' | 'producer' | 'production' | 'streamdeck' | 'analytics' | 'settings';
type ObsState = 'disconnected' | 'connecting' | 'connected' | 'error';
type AuthStatus = 'loading' | 'guest' | 'authenticated';
type AuthUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  emailVerified: boolean;
};

type TwitchConnection = {
  id: string;
  twitchUserId: string;
  username: string;
  tokenExpiresAt: string | null;
  scopes: string[];
  connectedAt: string;
  updatedAt: string;
};

type TwitchStatus = 'loading' | 'connected' | 'disconnected' | 'error';

type Workspace = { id: string; name: string; slug: string; role: string; created_at?: string };

type TwitchLiveData = {
  connected: boolean;
  channel: {
    id: string;
    login: string;
    displayName: string;
    profileImageUrl: string | null;
  };
  stream: {
    live: boolean;
    id: string | null;
    title: string | null;
    gameId: string | null;
    gameName: string | null;
    viewerCount: number;
    startedAt: string | null;
    language: string | null;
    thumbnailUrl: string | null;
    mature: boolean | null;
  };
  fetchedAt: string;
};

type TwitchLiveStatus = 'idle' | 'loading' | 'loaded' | 'error';

type OBSSceneItem = {
  sceneName: string;
  sceneItemId: number;
  sourceName: string;
  sourceUuid?: string;
  sourceType?: string;
  enabled: boolean;
  locked: boolean;
};

type OBSAudioSource = {
  inputName: string;
  inputKind?: string;
  muted: boolean;
  volumeMul: number;
  volumeDb: number;
};

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';

const navItems: { id: Page; label: string; icon: typeof LayoutDashboard; index: string }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, index: '01' },
  { id: 'producer', label: 'AI producer', icon: WandSparkles, index: '02' },
  { id: 'production', label: 'Production', icon: Clapperboard, index: '03' },
  { id: 'streamdeck', label: 'Stream Deck', icon: Command, index: '04' },
  { id: 'analytics', label: 'Analytics', icon: Activity, index: '05' },
];

const games = ['PUBG: BATTLEGROUNDS', 'EA SPORTS FC 26', 'FORTNITE', 'AMNESIA: THE BUNKER', 'OTHER'];

export default function App() {
  const [page, setPage] = useState<Page>('overview');

  // Authentication
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('');
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [showCreateWorkspace, setShowCreateWorkspace] = useState(false);
  const [workspaceName, setWorkspaceName] = useState('');

  // Twitch integration
  const [twitchStatus, setTwitchStatus] = useState<TwitchStatus>('loading');
  const [twitchAccount, setTwitchAccount] = useState<TwitchConnection | null>(null);
  const [twitchBusy, setTwitchBusy] = useState(false);
  const [twitchError, setTwitchError] = useState('');
  const [twitchLiveData, setTwitchLiveData] = useState<TwitchLiveData | null>(null);
  const [twitchLiveStatus, setTwitchLiveStatus] = useState<TwitchLiveStatus>('idle');
  const [twitchLiveError, setTwitchLiveError] = useState('');
  const [twitchLiveRefreshing, setTwitchLiveRefreshing] = useState(false);

  const [obsState, setObsState] = useState<ObsState>('disconnected');
  const [obs, setObs] = useState<OBSWebSocket | null>(null);
  const [obsPassword, setObsPassword] = useState('');
  const [obsHost, setObsHost] = useState('ws://127.0.0.1:4455');
  const [obsError, setObsError] = useState('');
  const [streamActive, setStreamActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [replayBufferActive, setReplayBufferActive] = useState(false);
  const [replayBufferBusy, setReplayBufferBusy] = useState(false);
  const [scenes, setScenes] = useState<string[]>([]);
  const [sceneItems, setSceneItems] = useState<OBSSceneItem[]>([]);
  const [sourceActionBusy, setSourceActionBusy] = useState<string | null>(null);
  const [audioSources, setAudioSources] = useState<OBSAudioSource[]>([]);
  const [audioActionBusy, setAudioActionBusy] = useState<string | null>(null);
  const [currentScene, setCurrentScene] = useState('');
  const [streamStats, setStreamStats] = useState({ bitrate: 0, fps: 0, dropped: 0, duration: '00:00:00' });
  const [game, setGame] = useState(games[0]);
  const [vibe, setVibe] = useState('Competitive but entertaining');
  const [streamNotes, setStreamNotes] = useState('Ranked matches, clutch moments and viewer interaction.');
  const [generated, setGenerated] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [toast, setToast] = useState('');
  const [showConnect, setShowConnect] = useState(false);
  const [obsReconnectPrompt, setObsReconnectPrompt] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('streamline-theme') as 'dark' | 'light') || 'dark');

  async function loadWorkspaces(preferredId?: string) {
    if (authStatus !== 'authenticated' && !authUser) return;
    setWorkspaceError('');
    try {
      const response = await fetch(`${API_URL}/api/v1/workspaces`, { credentials: 'include', cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error?.message || result?.message || 'Could not load workspaces.');
      const list = (result?.data?.workspaces ?? []) as Workspace[];
      setWorkspaces(list);
      const savedId = preferredId || localStorage.getItem('streamline-active-workspace');
      const next = list.find(item => item.id === savedId) || list[0];
      if (next) {
        setActiveWorkspaceId(next.id);
        localStorage.setItem('streamline-active-workspace', next.id);
        void loadTwitchStatus(next.id);
      } else {
        setActiveWorkspaceId('');
      }
    } catch (error) {
      setWorkspaceError(error instanceof Error ? error.message : 'Could not load workspaces.');
    }
  }

  async function createWorkspace() {
    const name = workspaceName.trim();
    if (!name || workspaceBusy) return;

    setWorkspaceBusy(true);
    setWorkspaceError('');
    try {
      const response = await fetch(`${API_URL}/api/v1/workspaces`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error?.message || result?.message || 'Could not create workspace.');
      }

      const created = result?.data?.workspace as Workspace | undefined;
      await loadWorkspaces(created?.id);
      setWorkspaceMenuOpen(false);
      setShowCreateWorkspace(false);
      setWorkspaceName('');
      setToast('Workspace created.');
    } catch (error) {
      setWorkspaceError(error instanceof Error ? error.message : 'Could not create workspace.');
    } finally {
      setWorkspaceBusy(false);
    }
  }

  function selectWorkspace(workspace: Workspace) {
    if (workspace.id === activeWorkspaceId) { setWorkspaceMenuOpen(false); return; }
    setActiveWorkspaceId(workspace.id);
    localStorage.setItem('streamline-active-workspace', workspace.id);
    setWorkspaceMenuOpen(false);
    setTwitchAccount(null);
    setTwitchLiveData(null);
    setTwitchLiveStatus('idle');
    setTwitchStatus('loading');
    setTwitchError('');
    void loadTwitchStatus(workspace.id);
  }

  // Restore an existing account session. If none exists, remain a guest.
  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const response = await fetch(`${API_URL}/api/auth/get-session`, {
          method: 'GET',
          credentials: 'include',
        });

        if (!response.ok) throw new Error('Session request failed');

        const data = await response.json();

        if (!active) return;

        if (data?.user) {
          setAuthUser(data.user as AuthUser);
          setAuthStatus('authenticated');
        } else {
          setAuthUser(null);
          setAuthStatus('guest');
        }
      } catch {
        if (active) {
          setAuthUser(null);
          setAuthStatus('guest');
        }
      }
    }

    void restoreSession();

    return () => {
      active = false;
    };
  }, []);

  // Load Twitch status only after the Streamline session has been restored.
  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadWorkspaces();
      return;
    }

    setWorkspaces([]);
    setActiveWorkspaceId('');
    setTwitchAccount(null);
    setTwitchError('');
    setTwitchStatus(authStatus === 'guest' ? 'disconnected' : 'loading');
  }, [authStatus]);

  // Handle the result returned by the Twitch OAuth callback.
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('twitch');

    if (!result) return;

    const messages: Record<string, string> = {
      connected: 'Twitch connected successfully.',
      authorization_denied: 'Twitch authorization was cancelled.',
      invalid_callback: 'The Twitch authorization callback was invalid.',
      invalid_or_expired_state: 'Twitch authorization expired. Please try again.',
      connection_failed: 'Twitch connection failed. Please try again.',
    };

    setPage('settings');
    setToast(messages[result] ?? 'Twitch returned an unknown authorization result.');

    url.searchParams.delete('twitch');
    window.history.replaceState(
      window.history.state,
      document.title,
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);

  useEffect(() => {
    localStorage.setItem('streamline-theme', theme);
  }, [theme]);

  // Restore OBS connection details after a page reload without opening
  // the OBS modal automatically. OBS is a local integration and must only
  // open its connection UI when the user explicitly chooses an OBS action.
  // The password is deliberately never persisted.
  useEffect(() => {
    const savedHost = localStorage.getItem('streamline-obs-host');
    const shouldReconnect =
      localStorage.getItem('streamline-obs-reconnect') === 'true';

    if (savedHost) setObsHost(savedHost);

    // Preserve the reconnect state so the next manually opened OBS dialog
    // is labelled "Reconnect your studio", but do not interrupt other flows.
    setObsReconnectPrompt(shouldReconnect);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError('');
    setAuthMessage('');
    setAuthLoading(true);

    try {
      const endpoint = authMode === 'signup'
        ? '/api/auth/sign-up/email'
        : '/api/auth/sign-in/email';

      const body = authMode === 'signup'
        ? {
            name: authName.trim(),
            email: authEmail.trim(),
            password: authPassword,
          }
        : {
            email: authEmail.trim(),
            password: authPassword,
          };

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.error) {
        throw new Error(
          data?.message ||
          data?.error?.message ||
          (authMode === 'signup' ? 'Could not create your account.' : 'Sign-in failed. Check your details.')
        );
      }

      if (authMode === 'signup') {
        setAuthMessage('Your account has been created. Check the local Worker terminal for the verification link, then open it to verify your email. After verification, sign in here.');
        setAuthMode('signin');
        setAuthPassword('');
        return;
      }

      const sessionResponse = await fetch(`${API_URL}/api/auth/get-session`, {
        method: 'GET',
        credentials: 'include',
      });

      const sessionData = await sessionResponse.json().catch(() => ({}));

      if (!sessionResponse.ok || !sessionData?.user) {
        throw new Error('Sign-in was accepted, but the session could not be restored. Please try again.');
      }

      setAuthUser(sessionData.user as AuthUser);
      setAuthStatus('authenticated');
      setShowAuth(false);
      setShowProfileMenu(false);
      setAuthPassword('');
      setToast('Signed in successfully');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    try {
      const response = await fetch(`${API_URL}/api/auth/sign-out`, {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) throw new Error('Sign-out failed');

      setAuthUser(null);
      setAuthStatus('guest');
      setShowProfileMenu(false);
      setToast('Signed out. You are now using guest access.');
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not sign out');
    }
  }

  async function loadTwitchStatus(workspaceId = activeWorkspaceId) {
    setTwitchStatus('loading');
    setTwitchError('');

    try {
      const response = await fetch(
        `${API_URL}/api/v1/integrations/twitch/status`,
        {
          method: 'GET',
          credentials: 'include',
          headers: workspaceId ? { 'X-Workspace-Id': workspaceId } : {},
        },
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result?.error?.message ||
          result?.message ||
          'Could not retrieve Twitch connection status.',
        );
      }

      const account = result?.data?.account ?? null;

      if (result?.data?.connected && account) {
        setTwitchAccount(account as TwitchConnection);
        setTwitchStatus('connected');
      } else {
        setTwitchAccount(null);
        setTwitchStatus('disconnected');
      }
    } catch (error) {
      setTwitchAccount(null);
      setTwitchStatus('error');
      setTwitchError(
        error instanceof Error
          ? error.message
          : 'Could not retrieve Twitch connection status.',
      );
    }
  }

  async function loadTwitchLive(showLoading = true) {
    if (authStatus !== 'authenticated' || twitchStatus !== 'connected') {
      setTwitchLiveData(null);
      setTwitchLiveStatus('idle');
      return;
    }

    if (showLoading) setTwitchLiveStatus('loading');
    setTwitchLiveError('');
    setTwitchLiveRefreshing(true);

    try {
      const response = await fetch(`${API_URL}/api/v1/integrations/twitch/live`, {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json', ...(activeWorkspaceId ? { 'X-Workspace-Id': activeWorkspaceId } : {}) },
        cache: 'no-store',
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result?.error?.message ||
          result?.message ||
          'Could not retrieve live Twitch information.',
        );
      }

      if (!result?.data?.channel || !result?.data?.stream) {
        throw new Error('Twitch returned an incomplete channel response.');
      }

      setTwitchLiveData(result.data as TwitchLiveData);
      setTwitchLiveStatus('loaded');
    } catch (error) {
      setTwitchLiveError(
        error instanceof Error
          ? error.message
          : 'Could not retrieve live Twitch information.',
      );
      setTwitchLiveStatus('error');
    } finally {
      setTwitchLiveRefreshing(false);
    }
  }

  useEffect(() => {
    if (page !== 'analytics' || authStatus !== 'authenticated' || twitchStatus !== 'connected') {
      return;
    }

    void loadTwitchLive();
    const interval = window.setInterval(() => {
      void loadTwitchLive(false);
    }, 60_000);

    return () => window.clearInterval(interval);
  }, [page, authStatus, twitchStatus]);

  async function connectTwitch() {
    if (authStatus !== 'authenticated') {
      setToast('Sign in to STREAMLINE before connecting Twitch.');
      openAuth('signin');
      return;
    }

    if (twitchBusy) return;

    setTwitchBusy(true);
    setTwitchError('');

    try {
      const response = await fetch(
        `${API_URL}/api/v1/integrations/twitch/connect?workspaceId=${encodeURIComponent(activeWorkspaceId)}`,
        {
          method: 'GET',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
          },
          cache: 'no-store',
        },
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result?.error?.message ||
            result?.message ||
            'Could not start Twitch connection.',
        );
      }

      const authorizationUrl = result?.data?.authorizationUrl;

      if (!authorizationUrl) {
        throw new Error('Twitch authorization URL was not returned.');
      }

      window.location.assign(authorizationUrl);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Could not connect to Twitch.';

      setTwitchError(message);
      setTwitchBusy(false);
    }
  }

  async function disconnectTwitch() {
    if (twitchBusy) return;

    const confirmed = window.confirm(
      'Disconnect your Twitch account from STREAMLINE?',
    );

    if (!confirmed) return;

    setTwitchBusy(true);
    setTwitchError('');

    try {
      const response = await fetch(
        `${API_URL}/api/v1/integrations/twitch/disconnect`,
        {
          method: 'POST',
          credentials: 'include',
          headers: activeWorkspaceId ? { 'X-Workspace-Id': activeWorkspaceId } : {},
        },
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result?.error?.message ||
          result?.message ||
          'Could not disconnect Twitch.',
        );
      }

      setTwitchAccount(null);
      setTwitchStatus('disconnected');
      setToast('Twitch disconnected successfully.');
    } catch (error) {
      setTwitchError(
        error instanceof Error
          ? error.message
          : 'Could not disconnect Twitch.',
      );
    } finally {
      setTwitchBusy(false);
    }
  }

  function openAuth(mode: 'signin' | 'signup') {
    setAuthMode(mode);
    setAuthError('');
    setAuthMessage('');
    setAuthPassword('');
    setShowProfileMenu(false);
    setShowAuth(true);
  }

  const statusLabel = obsState === 'connected' ? 'OBS CONNECTED' : obsState === 'connecting' ? 'CONNECTING' : obsState === 'error' ? 'CONNECTION ERROR' : 'OBS OFFLINE';
  const statusClass = obsState === 'connected' ? 'online' : obsState === 'connecting' ? 'pending' : 'offline';

  async function getSceneItems(client: OBSWebSocket, sceneNames: string[]): Promise<OBSSceneItem[]> {
    const sceneResults = await Promise.all(sceneNames.map(async sceneName => {
      const data = await client.call('GetSceneItemList', { sceneName });
      return Promise.all((data.sceneItems as any[]).map(async item => {
        const [enabledData, lockedData] = await Promise.all([
          client.call('GetSceneItemEnabled', { sceneName, sceneItemId: item.sceneItemId }),
          client.call('GetSceneItemLocked', { sceneName, sceneItemId: item.sceneItemId }),
        ]);

        return {
          sceneName,
          sceneItemId: Number(item.sceneItemId),
          sourceName: String(item.sourceName),
          sourceUuid: item.sourceUuid ? String(item.sourceUuid) : undefined,
          sourceType: item.inputKind ? String(item.inputKind) : undefined,
          enabled: Boolean(enabledData.sceneItemEnabled),
          locked: Boolean(lockedData.sceneItemLocked),
        } satisfies OBSSceneItem;
      }));
    }));

    return sceneResults.flat();
  }

  async function getAudioSources(client: OBSWebSocket): Promise<OBSAudioSource[]> {
    const data = await client.call('GetInputList');
    const inputs = (data.inputs || []) as any[];
    const results: (OBSAudioSource | null)[] = await Promise.all(inputs.map(async (input): Promise<OBSAudioSource | null> => {
      const inputName = String(input.inputName);
      try {
        const muteData: any = await client.call('GetInputMute', { inputName });
        let volumeMul = 1;
        let volumeDb = 0;
        try {
          const volumeData: any = await client.call('GetInputVolume', { inputName });
          volumeMul = Number.isFinite(Number(volumeData.inputVolumeMul)) ? Number(volumeData.inputVolumeMul) : 1;
          volumeDb = Number.isFinite(Number(volumeData.inputVolumeDb)) ? Number(volumeData.inputVolumeDb) : 0;
        } catch {
          // Keep the source available for mute control if OBS does not return its volume.
        }
        return {
          inputName,
          ...(input.inputKind ? { inputKind: String(input.inputKind) } : {}),
          muted: Boolean(muteData.inputMuted),
          volumeMul,
          volumeDb,
        };
      } catch {
        // Non-audio inputs do not support GetInputMute and are intentionally omitted.
        return null;
      }
    }));
    return results.filter((source) => source !== null);
  }

  async function refreshAudioSources(client: OBSWebSocket = obs as OBSWebSocket) {
    if (!client) return;
    const sources = await getAudioSources(client);
    setAudioSources(sources);
  }

  async function toggleAudioMute(source: OBSAudioSource) {
    if (!obs) return;
    setAudioActionBusy(source.inputName);
    try {
      await obs.call('SetInputMute', { inputName: source.inputName, inputMuted: !source.muted });
      await refreshAudioSources(obs);
    } catch (error) {
      setToast(error instanceof Error ? error.message : `Could not update ${source.inputName}`);
    } finally {
      setAudioActionBusy(null);
    }
  }

  async function changeAudioVolume(source: OBSAudioSource, volumeMul: number) {
    if (!obs) return;
    const nextVolume = Math.max(0, Math.min(2, volumeMul));
    setAudioSources(current => current.map(item => item.inputName === source.inputName ? { ...item, volumeMul: nextVolume } : item));
    try {
      await obs.call('SetInputVolume', { inputName: source.inputName, inputVolumeMul: nextVolume });
    } catch (error) {
      setToast(error instanceof Error ? error.message : `Could not update ${source.inputName} volume`);
      await refreshAudioSources(obs);
    }
  }

  async function refreshSceneItems(client: OBSWebSocket, sceneNames = scenes) {
    const items = await getSceneItems(client, sceneNames);
    setSceneItems(items);
  }

  async function toggleSceneItemVisibility(item: OBSSceneItem) {
    if (!obs) return;
    const key = `${item.sceneName}:${item.sceneItemId}`;
    setSourceActionBusy(key);
    try {
      await obs.call('SetSceneItemEnabled', {
        sceneName: item.sceneName,
        sceneItemId: item.sceneItemId,
        sceneItemEnabled: !item.enabled,
      });
      await refreshSceneItems(obs);
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not update source visibility');
    } finally {
      setSourceActionBusy(null);
    }
  }

  async function toggleSceneItemLock(item: OBSSceneItem) {
    if (!obs) return;
    const key = `${item.sceneName}:${item.sceneItemId}`;
    setSourceActionBusy(key);
    try {
      await obs.call('SetSceneItemLocked', {
        sceneName: item.sceneName,
        sceneItemId: item.sceneItemId,
        sceneItemLocked: !item.locked,
      });
      await refreshSceneItems(obs);
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not update source lock');
    } finally {
      setSourceActionBusy(null);
    }
  }

  async function connectOBS() {
    setObsState('connecting'); setObsError('');
    const client = new OBSWebSocket();
    try {
      await client.connect(obsHost, obsPassword || undefined, { rpcVersion: 1 });
      const [sceneData, streamData, recordData, stats] = await Promise.all([
        client.call('GetSceneList'), client.call('GetStreamStatus'), client.call('GetRecordStatus'), client.call('GetStats')
      ]);
      let initialReplayBufferActive = false;
      try {
        const replayStatus = await client.call('GetReplayBufferStatus');
        initialReplayBufferActive = Boolean(replayStatus.outputActive);
      } catch {
        // Replay Buffer may be unavailable or disabled in this OBS configuration.
      }
      const sceneNames = sceneData.scenes.map((s: any) => String(s.sceneName));
      const initialSceneItems = await getSceneItems(client, sceneNames);
      const initialAudioSources = await getAudioSources(client);

      localStorage.setItem('streamline-obs-host', obsHost);
      localStorage.setItem('streamline-obs-reconnect', 'true');
      setObsPassword('');
      setObsReconnectPrompt(false);
      setObs(client);
      setScenes(sceneNames);
      setSceneItems(initialSceneItems);
      setAudioSources(initialAudioSources);
      setCurrentScene(sceneData.currentProgramSceneName);
      setStreamActive(streamData.outputActive);
      setRecording(recordData.outputActive);
      setReplayBufferActive(initialReplayBufferActive);
      setStreamStats({ bitrate: 0, fps: Math.round(stats.activeFps || 0), dropped: 0, duration: '00:00:00' });
      setObsState('connected'); setShowConnect(false); setToast('OBS connection established');
      client.on('CurrentProgramSceneChanged', (d: any) => setCurrentScene(String(d.sceneName ?? '')));
      client.on('StreamStateChanged', (d: any) => setStreamActive(Boolean(d.outputActive)));
      client.on('RecordStateChanged', (d: any) => setRecording(Boolean(d.outputActive)));
      client.on('ReplayBufferStateChanged' as any, (d: any) => setReplayBufferActive(Boolean(d.outputActive)));
      client.on('Stats' as any, (d: any) => {
        setStreamStats(s => ({ ...s, fps: Math.round(Number(d.activeFps) || 0), dropped: Number(d.outputSkippedFrames) || 0 }));
      });
      client.on('SceneItemEnableStateChanged' as any, () => {
        void refreshSceneItems(client, sceneNames).catch(() => setToast('Could not refresh source visibility'));
      });
      client.on('SceneItemLockStateChanged' as any, () => {
        void refreshSceneItems(client, sceneNames).catch(() => setToast('Could not refresh source locks'));
      });
      client.on('InputMuteStateChanged' as any, (d: any) => {
        setAudioSources(current => current.map(source => source.inputName === d.inputName ? { ...source, muted: Boolean(d.inputMuted) } : source));
      });
      client.on('InputVolumeChanged' as any, (d: any) => {
        setAudioSources(current => current.map(source => source.inputName === d.inputName ? { ...source, volumeMul: Number(d.inputVolumeMul) || 0, volumeDb: Number(d.inputVolumeDb) || -100 } : source));
      });
      client.on('InputNameChanged' as any, () => {
        void refreshAudioSources(client).catch(() => setToast('Could not refresh audio sources'));
      });
      client.on('ConnectionClosed', () => {
        setObsState('disconnected');
        setObs(null);
        setSceneItems([]);
        setAudioSources([]);
        setReplayBufferActive(false);
      });
    } catch (e) {
      setObsState('error'); setObsError(e instanceof Error ? e.message : 'Unable to connect to OBS.');
      setToast('Could not connect to OBS');
      try { await client.disconnect(); } catch { /* no-op */ }
    }
  }

  async function disconnectOBS() {
    if (obs) { try { await obs.disconnect(); } catch { /* no-op */ } }
    localStorage.removeItem('streamline-obs-reconnect');
    setObsReconnectPrompt(false);
    setObs(null); setObsState('disconnected'); setScenes([]); setSceneItems([]); setAudioSources([]); setCurrentScene(''); setStreamActive(false); setRecording(false); setReplayBufferActive(false);
    setToast('OBS disconnected');
  }

  async function saveReplayBuffer() {
    if (!obs || !replayBufferActive || replayBufferBusy) return;
    setReplayBufferBusy(true);
    try {
      await obs.call('SaveReplayBuffer');
      setToast('Replay saved to the OBS replay directory');
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not save replay buffer');
    } finally {
      setReplayBufferBusy(false);
    }
  }

  async function obsAction(action: string, args: Record<string, unknown> = {}) {
    if (!obs) { setToast('Connect OBS first'); return; }
    try { await obs.call(action as never, args as never); setToast('Command sent to OBS'); }
    catch (e) { setToast(e instanceof Error ? e.message : 'OBS command failed'); }
  }

  async function refreshScenes() {
    if (!obs) { setToast('Connect OBS first'); return; }
    try {
      const data = await obs.call('GetSceneList');
      const sceneNames = data.scenes.map((scene: any) => String(scene.sceneName));
      const items = await getSceneItems(obs, sceneNames);
      const audio = await getAudioSources(obs);
      setAudioSources(audio);
      setScenes(sceneNames);
      setSceneItems(items);
      setCurrentScene(data.currentProgramSceneName);
      setToast('Scene collection refreshed');
    } catch (e) { setToast(e instanceof Error ? e.message : 'Could not refresh scenes'); }
  }

  function generateMetadata() {
    const gameName = game === 'OTHER' ? 'my game' : game;
    const shortGame = gameName.replace(': BATTLEGROUNDS', '').replace('EA SPORTS ', '');
    const options = [
      `${shortGame} LIVE | ${vibe.includes('Competitive') ? 'Road to the top' : 'Good games, good vibes'} | Come hang out`,
      `WE'RE LIVE. ${shortGame} sessions, unexpected moments & chat decides the chaos`,
      `${shortGame} but anything can happen | LIVE NOW`
    ];
    setTitle(options[0]);
    setDescription(`We're live with ${gameName}.\n\n${streamNotes}\n\nDrop into chat, say hello and be part of the stream.\n\n#${shortGame.replace(/[^a-z0-9]/gi, '')} #Gaming #Twitch`);
    setGenerated(true);
    setToast('Three title directions generated');
  }

  async function copyText(value: string) {
    try { await navigator.clipboard.writeText(value); setToast('Copied to clipboard'); }
    catch { setToast('Clipboard access unavailable'); }
  }

  const navLabel = useMemo(() => navItems.find(n => n.id === page)?.label ?? 'Settings', [page]);
  const deckSceneSources = sceneItems.filter(item => item.sceneName === currentScene).slice(0, 5);
  const deckAudioSources = audioSources.slice(0, Math.max(0, 25 - 4 - Math.min(scenes.length, 5) - deckSceneSources.length * 2));
  const deckUsedSlots = 4 + Math.min(scenes.length, 5) + deckAudioSources.length + deckSceneSources.length * 2;
  const profileInitial = authUser?.name?.charAt(0)?.toUpperCase() || 'S';

  return <div className="app-shell" data-theme={theme}>
    <style>{`
      .workspace-selector-wrap{position:relative;margin:14px 14px 22px}
      .workspace-switch{width:100%;display:flex;align-items:center;gap:10px;text-align:left;cursor:pointer}
      .workspace-switch>div:nth-child(2){flex:1;min-width:0}
      .workspace-switch strong,.workspace-menu-item strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .app-shell[data-theme="dark"] .workspace-switch strong,.app-shell[data-theme="dark"] .workspace-menu-item strong{color:#f4f0ff}
      .workspace-menu{position:absolute;z-index:60;top:calc(100% + 9px);left:0;right:0;padding:7px;border:1px solid rgba(170,150,210,.22);border-radius:13px;background:var(--panel,#17151f);box-shadow:0 18px 48px rgba(0,0,0,.42);transform-origin:top center;animation:workspace-menu-in .14s ease-out}
      @keyframes workspace-menu-in{from{opacity:0;transform:translateY(-5px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
      .workspace-menu-label{padding:8px 10px 7px;color:var(--muted,#888);font-size:9px;font-weight:700;letter-spacing:.14em}
      .workspace-menu-item,.workspace-create-button{width:100%;display:flex;align-items:center;gap:10px;padding:10px;border:0;border-radius:8px;background:transparent;color:inherit;text-align:left;cursor:pointer;transition:background .16s ease,color .16s ease}
      .workspace-menu-item>span:nth-child(2){flex:1;min-width:0}
      .workspace-menu-item strong{font-size:11px;font-weight:650}
      .workspace-menu-item small{display:block;margin-top:3px;opacity:.55;font-size:9px;letter-spacing:.09em}
      .workspace-menu-item:hover,.workspace-menu-item.selected,.workspace-create-button:hover{background:rgba(145,80,255,.12)}
      .workspace-menu-item.selected{color:#c7a8ff}
      .workspace-menu-icon{display:grid;place-items:center;flex:0 0 29px;width:29px;height:29px;border:1px solid rgba(160,120,230,.18);border-radius:8px;background:rgba(145,80,255,.11);color:#bd91ff}
      .workspace-menu-check{color:#bd91ff}
      .workspace-menu-divider{height:1px;margin:7px 3px;background:rgba(160,150,190,.14)}
      .workspace-create-button{padding:10px;color:#c5a3ff;font-size:11px;font-weight:600}
      .workspace-create-button:disabled{opacity:.5;cursor:wait}
      .workspace-menu-error{padding:8px;color:#ff8585;font-size:11px;line-height:1.5}
      .workspace-modal{width:min(440px,calc(100vw - 32px));padding:25px}
      .workspace-modal .modal-heading{margin-bottom:9px}
      .workspace-modal-intro{margin:0 0 22px;color:var(--muted,#999);font-size:12px;line-height:1.65}
      .workspace-modal .form-field{margin-bottom:18px}
      .workspace-modal input{width:100%}
      .workspace-modal-meta{display:flex;justify-content:space-between;gap:12px;margin-top:7px;color:var(--muted,#888);font-size:9px;letter-spacing:.06em}
      .workspace-modal-error{margin:0 0 14px}
      .workspace-modal-actions{display:flex;justify-content:flex-end;gap:9px;padding-top:5px}
      @media(max-width:600px){.workspace-menu{left:0;right:0}.workspace-modal{padding:21px}}
    `}</style>
    <DotField />

    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><img src="/streamline-wordmark.webp" alt="STREAMLINE" /><span className="brand-version">WORKSPACE / 001</span></div>
      <div className="workspace-selector-wrap">
        <button type="button" className="workspace-switch" onClick={() => setWorkspaceMenuOpen(value => !value)} disabled={authStatus !== 'authenticated' || workspaceBusy}>
          <div className="workspace-icon"><Radio size={16}/></div>
          <div><strong>{workspaces.find(item => item.id === activeWorkspaceId)?.name || (authStatus === 'authenticated' ? 'Loading workspace' : 'Guest workspace')}</strong><small>{workspaces.find(item => item.id === activeWorkspaceId)?.role?.toUpperCase() || 'WORKSPACE'}</small></div>
          <ChevronDown size={14}/>
        </button>
        {workspaceMenuOpen && <div className="workspace-menu">
          {workspaces.map(workspace => <button type="button" key={workspace.id} className={`workspace-menu-item ${workspace.id === activeWorkspaceId ? 'selected' : ''}`} onClick={() => selectWorkspace(workspace)}>
            <span className="workspace-menu-icon"><Radio size={14}/></span><span><strong>{workspace.name}</strong><small>{workspace.role.toUpperCase()}</small></span>{workspace.id === activeWorkspaceId && <Check size={15}/>}
          </button>)}
          <div className="workspace-menu-divider"/>
          <button type="button" className="workspace-create-button" onClick={() => { setWorkspaceError(''); setWorkspaceName(''); setWorkspaceMenuOpen(false); setShowCreateWorkspace(true); }} disabled={workspaceBusy}><UserPlus size={15}/>Create workspace<span style={{marginLeft:'auto',opacity:.55}}>+</span></button>
          {workspaceError && <div className="workspace-menu-error">{workspaceError}</div>}
        </div>}
      </div>
      <div className="nav-caption">WORKSPACE</div>
      <nav>{navItems.map(item => { const Icon = item.icon; return <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => { setPage(item.id); setSidebarOpen(false); }}><Icon size={17}/><span>{item.label}</span><small>{item.index}</small></button>; })}</nav>
      <div className="nav-caption system-caption">SYSTEM</div>
      <button className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => { setPage('settings'); setSidebarOpen(false); }}><Settings size={17}/><span>Settings & integrations</span></button>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-icon"><CircleHelp size={16}/></div><div><strong>Need a hand?</strong><small>Connection guides & setup</small></div><ExternalLink size={13}/></div>
        <CatBuddy />
        <div className="profile-row">
          <div className="avatar">{authStatus === 'authenticated' ? profileInitial : 'S'}</div>
          <div><strong>{authStatus === 'authenticated' ? authUser?.name : 'Guest workspace'}</strong><small>{authStatus === 'authenticated' ? 'SIGNED IN' : 'GUEST ACCESS'}</small></div>
          <button className="icon-button" title="Account" onClick={() => authStatus === 'authenticated' ? setShowProfileMenu(v => !v) : openAuth('signin')}>
            {authStatus === 'authenticated' ? <UserRound size={16}/> : <LogIn size={16}/>}
          </button>
        </div>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div className="topbar-left">
          <button className="mobile-menu icon-button" onClick={() => setSidebarOpen(v => !v)}><Menu size={19}/></button>
          <span className="breadcrumb">WORKSPACE <span>/</span> {navLabel.toUpperCase()}</span>
        </div>
        <div className="topbar-right">
          <button className="theme-toggle icon-button" type="button" onClick={() => setTheme(value => value === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}</button>
          <div className={`connection-pill ${statusClass}`}><span className="status-dot"/>{statusLabel}</div>
          <button className="icon-button notification-button" title="Notifications"><Bell size={17}/><i/></button>
          <button className="top-avatar" onClick={() => authStatus === 'authenticated' ? setShowProfileMenu(v => !v) : openAuth('signin')} title={authStatus === 'authenticated' ? 'Account menu' : 'Sign in'}>
            {authStatus === 'authenticated' ? profileInitial : 'S'}
          </button>
        </div>
      </header>

      {showProfileMenu && authStatus === 'authenticated' && <div className="profile-menu">
        <div className="profile-menu-heading">
          <strong>{authUser?.name}</strong>
          <small>{authUser?.email}</small>
        </div>
        <button onClick={() => { setPage('settings'); setShowProfileMenu(false); }}><Settings size={15}/> Account settings</button>
        <button onClick={() => void handleSignOut()}><LogOut size={15}/> Sign out</button>
      </div>}

      <div className="page-wrap">
        {page === 'overview' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> STREAMING OPERATIONS / 001</div><h1>Command <em>centre.</em></h1><p>Your production workflow, in one place. Ready when you are.</p></div><button className="button button-primary" onClick={() => setShowConnect(true)}>{obsState === 'connected' ? <><Check size={16}/> OBS connected</> : <><Link2 size={16}/> Connect OBS</>}</button></div>
          {authStatus !== 'authenticated' && <div className="guest-banner"><div><strong>You're using STREAMLINE as a guest.</strong><p>Your current preferences stay in this browser. Create an account to access your workspace across devices.</p></div><button className="button button-secondary" onClick={() => openAuth('signup')}><UserPlus size={15}/> Create free account</button></div>}
          <section className="metric-grid">
            <Metric label="STREAM STATUS" value={streamActive ? 'LIVE' : 'OFFLINE'} detail={streamActive ? 'Broadcast is active' : 'Waiting for broadcast'} icon={Radio} accent={streamActive ? 'purple' : ''} />
            <Metric label="OUTPUT FPS" value={obsState === 'connected' ? String(streamStats.fps) : '--'} detail="Frames per second" icon={Gauge}/>
            <Metric label="DROPPED FRAMES" value={obsState === 'connected' ? String(streamStats.dropped) : '--'} detail="Since OBS connected" icon={Activity}/>
            <Metric label="RECORDING" value={recording ? 'ACTIVE' : 'INACTIVE'} detail={recording ? 'Local recording running' : 'No local recording'} icon={Video} accent={recording ? 'purple' : ''}/>
          </section>
          <section className="overview-grid">
            <div className="panel production-panel"><PanelHeader kicker="01 / PRODUCTION" title="Live control" action="OPEN PRODUCTION" onAction={() => setPage('production')}/><div className="live-preview"><div className="preview-top"><span><span className={`status-dot ${streamActive ? 'pulse' : ''}`}/>{streamActive ? 'ON AIR' : 'STANDBY'}</span><span>LOCAL OBS SESSION</span></div><div className="preview-center"><div className="preview-symbol"><Radio size={27}/></div><strong>{streamActive ? 'You are live.' : 'Your stream starts here.'}</strong><small>{obsState === 'connected' ? 'OBS IS CONNECTED AND READY' : 'CONNECT OBS TO ENABLE LIVE CONTROLS'}</small></div><div className="preview-bottom"><span>STREAM OUTPUT</span><span>{obsState === 'connected' ? 'CONNECTED' : 'NOT CONNECTED'}</span></div></div><div className="control-row"><button className="button button-primary" disabled={obsState !== 'connected' || streamActive} onClick={() => void obsAction('StartStream')}><Radio size={15}/> Start stream</button><button className="button button-secondary" disabled={obsState !== 'connected' || !streamActive} onClick={() => void obsAction('StopStream')}><Square size={14}/> Stop stream</button><button className="button button-ghost" disabled={obsState !== 'connected'} onClick={() => void obsAction(recording ? 'StopRecord' : 'StartRecord')}>{recording ? 'Stop recording' : 'Record'}</button></div></div>
            <div className="panel connection-panel"><PanelHeader kicker="02 / CONNECTION" title="OBS status"/><div className="connection-visual"><div className={`connection-orbit ${obsState === 'connected' ? 'is-connected' : ''}`}><div className="orbit-core"><Monitor size={25}/></div><span className="orbit-point"/></div><div className="connection-copy"><strong>{obsState === 'connected' ? 'Connection established' : obsState === 'connecting' ? 'Connecting to OBS...' : 'No active connection'}</strong><small>{obsState === 'connected' ? obsHost : 'OBS Studio · WebSocket 5.x'}</small></div></div>{obsError && <div className="error-message">{obsError}</div>}<div className="connection-footer"><div><span className="mini-label">ENDPOINT</span><strong>{obsHost.replace('ws://', '')}</strong></div><button className="text-button" onClick={() => setShowConnect(true)}>{obsState === 'connected' ? 'MANAGE' : 'SET UP'} <ExternalLink size={12}/></button></div></div>
          </section>
          <section className="lower-grid"><div className="panel quick-panel"><PanelHeader kicker="03 / QUICK ACCESS" title="Production tools"/><div className="tool-list"><ToolRow icon={WandSparkles} title="AI stream producer" detail="Titles, descriptions & stream ideas" onClick={() => setPage('producer')}/><ToolRow icon={AudioLines} title="Audio & scenes" detail="Control your OBS production setup" onClick={() => setPage('production')}/><ToolRow icon={Gauge} title="Stream analytics" detail="Review your broadcast performance" onClick={() => setPage('analytics')}/></div></div><div className="panel checklist-panel"><PanelHeader kicker="04 / PRE-FLIGHT" title="Stream readiness"/><div className="checklist"><CheckItem label="OBS Studio installed" done/><CheckItem label="WebSocket enabled" done={obsState === 'connected'}/><CheckItem label="Production scenes detected" done={scenes.length > 0}/><CheckItem label="Stream output verified" done={obsState === 'connected'}/></div><div className="checklist-note"><ShieldCheck size={15}/> {obsState === 'connected' ? 'Your local production link is active.' : 'Connect OBS to complete your pre-flight check.'}</div></div></section>
          <FooterNote/>
        </>}

        {page === 'producer' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> CREATIVE WORKFLOW / 002</div><h1>AI stream <em>producer.</em></h1><p>Build your stream metadata in seconds. No paid AI service required.</p></div><div className="free-chip"><Zap size={14}/> LOCAL GENERATION / FREE</div></div>
          <div className="producer-layout"><section className="panel producer-form"><PanelHeader kicker="01 / INPUT" title="Set the scene"/><div className="form-field"><label>GAME / CATEGORY</label><select value={game} onChange={e => setGame(e.target.value)}>{games.map(g => <option key={g}>{g}</option>)}</select></div><div className="form-field"><label>STREAM VIBE</label><select value={vibe} onChange={e => setVibe(e.target.value)}><option>Competitive but entertaining</option><option>Relaxed and community focused</option><option>High energy and chaotic</option><option>Challenge run / achievement hunt</option></select></div><div className="form-field"><label>WHAT'S HAPPENING ON STREAM?</label><textarea value={streamNotes} onChange={e => setStreamNotes(e.target.value)} rows={5}/><small className="field-hint">Add your stream plan, challenge or anything viewers should know.</small></div><button className="button button-primary generate-button" onClick={generateMetadata}><Sparkles size={16}/> Generate stream package</button><p className="privacy-note"><ShieldCheck size={13}/> Runs locally in your browser. Your input is not sent to an AI provider.</p></section><section className="producer-output"><div className="panel output-panel"><PanelHeader kicker="02 / OUTPUT" title="Your stream package" action="COPY ALL" onAction={() => copyText(`${title}\n\n${description}`)}/>{generated ? <><div className="output-block"><div className="output-label"><span>STREAM TITLE</span><button className="icon-button" onClick={() => void copyText(title)}><Copy size={14}/></button></div><h3>{title}</h3><div className="output-meta">{title.length} CHARACTERS <span/> TITLE OPTION 01</div></div><div className="output-block"><div className="output-label"><span>DESCRIPTION</span><button className="icon-button" onClick={() => void copyText(description)}><Copy size={14}/></button></div><p className="description-output">{description}</p></div><div className="output-block"><div className="output-label"><span>CONTENT TAGS</span></div><div className="tag-cloud">{['English', 'Gaming', 'Live', game.split(':')[0].replace('EA SPORTS ', '')].map(t => <span key={t}><Tags size={11}/>{t}</span>)}</div></div></> : <div className="empty-output"><div className="empty-icon"><Bot size={25}/></div><strong>Your stream package will appear here.</strong><p>Choose a game, set the vibe and generate your first set of metadata.</p></div>}</div><div className="method-note"><div className="method-icon"><Command size={16}/></div><div><strong>How this works</strong><p>STREAMLINE uses a deterministic local content engine in this first build. It is transparent, instant and free. We can add an optional free inference provider later if the product needs richer AI reasoning.</p></div></div></section></div><FooterNote/></>}

        {page === 'production' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> BROADCAST MANAGEMENT / 003</div><h1>Production <em>control.</em></h1><p>Manage your local OBS session without leaving STREAMLINE.</p></div><button className="button button-secondary" onClick={() => setShowConnect(true)}><Link2 size={15}/> {obsState === 'connected' ? 'Connection settings' : 'Connect OBS'}</button></div>
          <div className="production-layout">
            <section className="panel">
              <PanelHeader kicker="01 / SCENE COLLECTION" title="Program scenes" action="REFRESH" onAction={() => void refreshScenes()}/>
              {obsState === 'connected' ? <div className="scene-list">{scenes.map((scene, i) => <button key={scene} className={`scene-item ${currentScene === scene ? 'selected' : ''}`} onClick={() => void obsAction('SetCurrentProgramScene', { sceneName: scene })}><span className="scene-index">{String(i + 1).padStart(2, '0')}</span><span className="scene-name">{scene}</span>{currentScene === scene ? <span className="scene-live"><span className="status-dot"/> PROGRAM</span> : <span className="scene-select">SET SCENE</span>}</button>)}</div> : <EmptyState icon={Monitor} title="No scenes detected" text="Connect OBS to read your scene collection and switch your program scene." onClick={() => setShowConnect(true)}/>}
            </section>

            <section className="panel source-panel">
              <PanelHeader kicker="02 / SCENE SOURCES" title="Source visibility"/>
              {obsState === 'connected' && currentScene ? <>
                <div className="source-scene-label">CURRENT PROGRAM SCENE <strong>{currentScene}</strong></div>
                <div className="source-list">
                  {sceneItems.filter(item => item.sceneName === currentScene).map(item => {
                    const busy = sourceActionBusy === `${item.sceneName}:${item.sceneItemId}`;
                    return <div className={`source-item ${item.enabled ? '' : 'is-hidden'}`} key={`${item.sceneName}-${item.sceneItemId}`}>
                      <div className="source-copy">
                        <strong className="source-name">{item.sourceName}</strong>
                        <small>{item.enabled ? 'VISIBLE' : 'HIDDEN'} <span>·</span> {item.locked ? 'LOCKED' : 'UNLOCKED'}</small>
                      </div>
                      <div className="source-actions">
                        <button className={`source-control ${item.enabled ? 'active' : ''}`} type="button" title={item.enabled ? 'Hide source' : 'Show source'} aria-label={`${item.enabled ? 'Hide' : 'Show'} ${item.sourceName}`} disabled={busy} onClick={() => void toggleSceneItemVisibility(item)}>
                          {item.enabled ? <Eye size={16}/> : <EyeOff size={16}/>}
                        </button>
                        <button className={`source-control ${item.locked ? 'active' : ''}`} type="button" title={item.locked ? 'Unlock source' : 'Lock source'} aria-label={`${item.locked ? 'Unlock' : 'Lock'} ${item.sourceName}`} disabled={busy} onClick={() => void toggleSceneItemLock(item)}>
                          {item.locked ? <Lock size={16}/> : <Unlock size={16}/>}
                        </button>
                      </div>
                    </div>;
                  })}
                  {sceneItems.filter(item => item.sceneName === currentScene).length === 0 && <div className="source-empty">No sources found in this scene.</div>}
                </div>
              </> : <EmptyState icon={Eye} title="No scene sources detected" text="Connect OBS to view and control the visibility and lock state of sources in your current scene." onClick={() => setShowConnect(true)}/>}
            </section>

            <section className="panel">
              <PanelHeader kicker="03 / OUTPUT CONTROL" title="Broadcast controls"/>
              <div className="broadcast-actions"><div className="broadcast-action"><div><strong>Stream output</strong><small>{streamActive ? 'Broadcast currently live' : 'Broadcast currently stopped'}</small></div><button className={`toggle-button ${streamActive ? 'on' : ''}`} disabled={obsState !== 'connected'} onClick={() => void obsAction(streamActive ? 'StopStream' : 'StartStream')}><span/></button></div><div className="broadcast-action"><div><strong>Local recording</strong><small>{recording ? 'Recording in progress' : 'Recording is stopped'}</small></div><button className={`toggle-button ${recording ? 'on' : ''}`} disabled={obsState !== 'connected'} onClick={() => void obsAction(recording ? 'StopRecord' : 'StartRecord')}><span/></button></div></div>
              <div className="control-warning"><ShieldCheck size={15}/> Controls are disabled until a local OBS connection is established.</div>
            </section>

            <section className="panel audio-panel">
              <PanelHeader kicker="04 / AUDIO" title="Audio sources" action={obsState === 'connected' ? 'REFRESH' : undefined} onAction={() => void refreshAudioSources()}/>
              {obsState === 'connected' ? audioSources.length > 0 ? <div className="audio-source-list">
                {audioSources.map(source => {
                  const busy = audioActionBusy === source.inputName;
                  const percent = Math.round(source.volumeMul * 100);
                  const dbLabel = source.volumeMul <= 0 ? '-∞ dB' : `${source.volumeDb.toFixed(1)} dB`;
                  return <div className={`audio-source-item ${source.muted ? 'is-muted' : ''}`} key={source.inputName}>
                    <div className="audio-source-top">
                      <div className="audio-source-identity">
                        <span className="audio-source-icon"><AudioLines size={15}/></span>
                        <div className="audio-source-copy"><strong title={source.inputName}>{source.inputName}</strong><small>{source.muted ? 'MUTED' : 'LIVE'} <span>·</span> {dbLabel}</small></div>
                      </div>
                      <button className={`audio-mute-button ${source.muted ? 'is-muted' : 'is-live'}`} type="button" title={source.muted ? 'Unmute source' : 'Mute source'} aria-label={`${source.muted ? 'Unmute' : 'Mute'} ${source.inputName}`} disabled={busy} onClick={() => void toggleAudioMute(source)}>
                        {source.muted ? <VolumeX size={16}/> : <Volume2 size={16}/>}
                        <span>{source.muted ? 'UNMUTE' : 'MUTE'}</span>
                      </button>
                    </div>
                    <div className="audio-volume-row">
                      <span className="audio-volume-label">LEVEL</span>
                      <input aria-label={`${source.inputName} volume`} type="range" min="0" max="2" step="0.01" value={Math.min(2, Math.max(0, source.volumeMul))} disabled={busy} onChange={event => void changeAudioVolume(source, Number(event.target.value))}/>
                      <strong>{percent}%</strong>
                    </div>
                  </div>;
                })}
              </div> : <div className="audio-empty"><div className="empty-icon"><AudioLines size={23}/></div><strong>No audio inputs detected</strong><p>OBS is connected, but no audio-capable inputs were returned.</p></div> : <EmptyState icon={AudioLines} title="Connect OBS to manage audio" text="Connect to OBS to detect audio inputs and control mute and volume levels." onClick={() => setShowConnect(true)}/>}
            </section>

            <section className="panel health-panel">
              <PanelHeader kicker="05 / STREAM HEALTH" title="Output diagnostics"/>
              <div className="health-stats"><div><small>ACTIVE FPS</small><strong>{obsState === 'connected' ? streamStats.fps : '--'}</strong></div><div><small>DROPPED FRAMES</small><strong>{obsState === 'connected' ? streamStats.dropped : '--'}</strong></div><div><small>BITRATE</small><strong>-- <i>KBPS</i></strong></div></div>
              <p className="field-hint">Live output metrics update when OBS reports them. Bitrate sampling is scheduled for the next integration pass.</p>
            </section>
          </div><FooterNote/></>}

        {page === 'streamdeck' && <>
          <div className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-line"/> LIVE PRODUCTION / 004</div><h1>Stream <em>deck.</em></h1><p>Your essential OBS controls, one click away.</p></div>
            <div className={`deck-connection-state ${obsState === 'connected' ? 'is-connected' : ''}`}><span className="status-dot"/>{obsState === 'connected' ? 'OBS CONNECTED' : 'OBS NOT CONNECTED'}</div>
          </div>
          <section className="panel deck-workspace">
            <div className="deck-toolbar"><div><span className="eyebrow">CONTROL SURFACE / 025 KEYS</span><h2>Studio controls</h2><p>Expanded 5 × 5 layout with broadcast, replay, scene, audio and current-scene source controls.</p></div><button className="button button-secondary" onClick={() => setShowConnect(true)}><Link2 size={15}/>{obsState === 'connected' ? 'Connection settings' : 'Connect OBS'}</button></div>
            {obsState === 'connected' ? <div className="deck-grid">
              <button className={`deck-key deck-key-system ${streamActive ? 'is-active' : ''}`} type="button" onClick={() => void obsAction(streamActive ? 'StopStream' : 'StartStream')}>
                <span className="deck-key-icon"><Radio size={22}/></span><strong>{streamActive ? 'STOP STREAM' : 'START STREAM'}</strong><small>{streamActive ? 'BROADCAST LIVE' : 'BROADCAST OFF'}</small>
              </button>
              <button className={`deck-key deck-key-system ${recording ? 'is-active' : ''}`} type="button" onClick={() => void obsAction(recording ? 'StopRecord' : 'StartRecord')}>
                <span className="deck-key-icon"><Video size={22}/></span><strong>{recording ? 'STOP RECORD' : 'START RECORD'}</strong><small>{recording ? 'RECORDING' : 'NOT RECORDING'}</small>
              </button>
              <button className={`deck-key deck-key-system ${replayBufferActive ? 'is-active' : ''}`} type="button" onClick={() => void obsAction(replayBufferActive ? 'StopReplayBuffer' : 'StartReplayBuffer')}>
                <span className="deck-key-icon"><Repeat2 size={22}/></span><strong>{replayBufferActive ? 'STOP REPLAY' : 'START REPLAY'}</strong><small>{replayBufferActive ? 'BUFFER ACTIVE' : 'BUFFER STOPPED'}</small>
              </button>
              <button className="deck-key deck-key-system" type="button" disabled={!replayBufferActive || replayBufferBusy} onClick={() => void saveReplayBuffer()}>
                <span className="deck-key-icon"><Save size={22}/></span><strong>SAVE REPLAY</strong><small>{replayBufferBusy ? 'SAVING...' : replayBufferActive ? 'SAVE LAST MOMENTS' : 'START BUFFER FIRST'}</small>
              </button>
              {scenes.slice(0, 5).map((scene, index) => <button key={`scene-${scene}`} className={`deck-key ${currentScene === scene ? 'is-active' : ''}`} type="button" onClick={() => void obsAction('SetCurrentProgramScene', { sceneName: scene })}>
                <span className="deck-key-index">{String(index + 5).padStart(2, '0')}</span><span className="deck-key-icon"><Monitor size={21}/></span><strong>{scene}</strong><small>{currentScene === scene ? 'ON PROGRAM' : 'SWITCH SCENE'}</small>
              </button>)}
              {deckAudioSources.map((source, index) => <button key={`audio-${source.inputName}`} className={`deck-key ${source.muted ? 'is-muted' : 'is-active'}`} type="button" onClick={() => void toggleAudioMute(source)}>
                <span className="deck-key-index">{String(5 + Math.min(scenes.length, 5) + index).padStart(2, '0')}</span><span className="deck-key-icon">{source.muted ? <VolumeX size={21}/> : <Volume2 size={21}/>}</span><strong>{source.inputName}</strong><small>{source.muted ? 'MUTED · CLICK TO UNMUTE' : 'LIVE · CLICK TO MUTE'}</small>
              </button>)}
              {deckSceneSources.map((item, index) => {
                const key = `${item.sceneName}:${item.sceneItemId}`;
                const busy = sourceActionBusy === key;
                const slot = 4 + Math.min(scenes.length, 5) + deckAudioSources.length + index * 2 + 1;
                return <Fragment key={`deck-source-${key}`}>
                  <button className={`deck-key deck-key-source ${item.enabled ? 'is-active' : 'is-muted'}`} type="button" disabled={busy} title={`${item.enabled ? 'Hide' : 'Show'} ${item.sourceName} in ${item.sceneName}`} onClick={() => void toggleSceneItemVisibility(item)}>
                    <span className="deck-key-index">{String(slot).padStart(2, '0')}</span><span className="deck-key-icon">{item.enabled ? <Eye size={21}/> : <EyeOff size={21}/>}</span><strong>{item.sourceName}</strong><small>{item.enabled ? 'VISIBLE · CLICK TO HIDE' : 'HIDDEN · CLICK TO SHOW'}</small>
                  </button>
                  <button className={`deck-key deck-key-source ${item.locked ? 'is-active' : ''}`} type="button" disabled={busy} title={`${item.locked ? 'Unlock' : 'Lock'} ${item.sourceName} in ${item.sceneName}`} onClick={() => void toggleSceneItemLock(item)}>
                    <span className="deck-key-index">{String(slot + 1).padStart(2, '0')}</span><span className="deck-key-icon">{item.locked ? <Lock size={21}/> : <Unlock size={21}/>}</span><strong>{item.sourceName}</strong><small>{item.locked ? 'LOCKED · CLICK TO UNLOCK' : 'UNLOCKED · CLICK TO LOCK'}</small>
                  </button>
                </Fragment>;
              })}
              {Array.from({ length: Math.max(0, 25 - deckUsedSlots) }, (_, index) => <div key={`empty-${index}`} className="deck-key deck-key-empty"><span className="deck-key-icon"><Command size={20}/></span><strong>EMPTY SLOT</strong><small>AVAILABLE LATER</small></div>)}
            </div> : <EmptyState icon={Command} title="Connect OBS to load your controls" text="Once connected, STREAMLINE will populate this control surface with your scenes, audio sources and broadcast actions." onClick={() => setShowConnect(true)}/>}
            <div className="deck-footnote"><ShieldCheck size={14}/><span>Source visibility and lock keys control items in the currently selected OBS scene. All states stay synchronised with OBS.</span></div>
          </section>
          <FooterNote/>
        </>}

        {page === 'analytics' && <>
          <div className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line"/> PERFORMANCE / 005</div>
              <h1>Stream <em>intelligence.</em></h1>
              <p>A clear view of broadcast performance, without vanity metrics.</p>
            </div>
            <div className="free-chip">LIVE CHANNEL DATA</div>
          </div>

          {twitchStatus === 'disconnected' && <div className="analytics-notice">
            <Twitch size={17}/>
            <div>
              <strong>Connect your Twitch channel</strong>
              <p>Authorize Twitch in Settings to retrieve your channel profile, current broadcast and live viewer count.</p>
              <button className="button button-secondary" type="button" onClick={() => setPage('settings')}><Twitch size={15}/> Configure Twitch</button>
            </div>
          </div>}

          {twitchStatus === 'loading' && <section className="panel analytics-empty">
            <div className="analytics-empty-copy"><span className="eyebrow">TWITCH INTEGRATION</span><h2>Checking your connection.</h2><p>STREAMLINE is checking whether your Twitch account is connected.</p></div>
          </section>}

          {twitchStatus === 'error' && <div className="analytics-notice">
            <Activity size={17}/><div><strong>Could not check Twitch connection</strong><p>{twitchError || 'Try refreshing the Twitch connection from Settings.'}</p>
            <button className="button button-secondary" type="button" onClick={() => void loadTwitchStatus()}><RefreshCw size={15}/> Retry connection check</button></div>
          </div>}

          {twitchStatus === 'connected' && <>
            {twitchLiveStatus === 'loading' && !twitchLiveData && <section className="panel analytics-empty"><div className="analytics-empty-copy"><span className="eyebrow">TWITCH DATA</span><h2>Loading channel data.</h2><p>Fetching your current Twitch channel and broadcast status.</p></div></section>}

            {twitchLiveStatus === 'error' && <div className="analytics-notice">
              <Activity size={17}/><div><strong>Live Twitch data unavailable</strong><p>{twitchLiveError || 'Could not retrieve your current channel information.'}</p>
              <button className="button button-secondary" type="button" onClick={() => void loadTwitchLive()}><RefreshCw size={15}/> Try again</button></div>
            </div>}

            {twitchLiveData && <>
              <section className="panel twitch-live-panel">
                <div className="twitch-live-header">
                  <div className="twitch-channel-identity">
                    {twitchLiveData.channel.profileImageUrl
                      ? <img className="twitch-channel-avatar" src={twitchLiveData.channel.profileImageUrl} alt={`${twitchLiveData.channel.displayName} profile`}/>
                      : <div className="twitch-channel-avatar twitch-avatar-fallback"><Twitch size={22}/></div>}
                    <div><span className="eyebrow">CONNECTED CHANNEL</span><h2>{twitchLiveData.channel.displayName}</h2><p>@{twitchLiveData.channel.login}</p></div>
                  </div>
                  <div className={`twitch-live-state ${twitchLiveData.stream.live ? 'is-live' : 'is-offline'}`}><span className="status-dot"/>{twitchLiveData.stream.live ? 'LIVE NOW' : 'OFFLINE'}</div>
                </div>

                {twitchLiveData.stream.live ? <div className="twitch-stream-details">
                  {twitchLiveData.stream.thumbnailUrl && <img className="twitch-stream-thumbnail" src={twitchLiveData.stream.thumbnailUrl.replace('{width}', '640').replace('{height}', '360')} alt="Current Twitch stream thumbnail"/>}
                  <div className="twitch-stream-copy">
                    <span className="eyebrow">CURRENT BROADCAST</span>
                    <h3>{twitchLiveData.stream.title || 'Untitled broadcast'}</h3>
                    <p>{twitchLiveData.stream.gameName || 'Category not provided'}{twitchLiveData.stream.language ? ` · ${twitchLiveData.stream.language.toUpperCase()}` : ''}</p>
                    {twitchLiveData.stream.startedAt && <small>Started {new Date(twitchLiveData.stream.startedAt).toLocaleString()}</small>}
                  </div>
                </div> : <div className="twitch-offline-copy"><strong>Your channel is not live right now.</strong><p>When you start a broadcast, its title, category, start time and live viewer count will appear here.</p></div>}

                <div className="twitch-fetch-info"><span>{twitchLiveRefreshing ? 'REFRESHING CHANNEL DATA...' : `LAST CHECKED ${new Date(twitchLiveData.fetchedAt).toLocaleTimeString()}`}</span>
                  <button className="button button-secondary" type="button" onClick={() => void loadTwitchLive()} disabled={twitchLiveRefreshing}><RefreshCw size={14}/> Refresh</button>
                </div>
              </section>

              <div className="metric-grid analytics-metrics">
                <Metric label="CURRENT VIEWERS" value={twitchLiveData.stream.live ? twitchLiveData.stream.viewerCount.toLocaleString() : '0'} detail={twitchLiveData.stream.live ? 'Live Twitch audience' : 'Channel currently offline'} icon={Eye}/>
                <Metric label="CURRENT FPS" value={obsState === 'connected' ? String(streamStats.fps) : '--'} detail="OBS active frame rate" icon={Gauge}/>
                <Metric label="DROPPED FRAMES" value={obsState === 'connected' ? String(streamStats.dropped) : '--'} detail="OBS output skipped frames" icon={Activity}/>
                <Metric label="BROADCAST" value={twitchLiveData.stream.live ? 'LIVE' : 'OFFLINE'} detail="Twitch channel status" icon={Radio}/>
              </div>
            </>}
          </>}
          <FooterNote/>
        </>}

        {page === 'settings' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> CONFIGURATION / 005</div><h1>System <em>settings.</em></h1><p>Manage local connections and your STREAMLINE workspace.</p></div></div>
          <div className="settings-layout">
            <section className="panel settings-panel">
              <PanelHeader kicker="01 / ACCOUNT" title="Your account"/>
              {authStatus === 'authenticated' ? <>
                <div className="integration-row"><div className="integration-logo"><UserRound size={19}/></div><div className="integration-copy"><strong>{authUser?.name}</strong><small>{authUser?.email}</small></div><span className="connected-label"><Check size={12}/> SIGNED IN</span></div>
                <p className="settings-description">Your account is connected. Cross-device workspace syncing and saved stream history will be enabled as the cloud data features are implemented.</p>
                <button className="button button-secondary" onClick={() => void handleSignOut()}><LogOut size={15}/> Sign out</button>
              </> : <>
                <div className="integration-row"><div className="integration-logo"><UserRound size={19}/></div><div className="integration-copy"><strong>Guest access</strong><small>No account currently signed in</small></div><span className="coming-soon">GUEST</span></div>
                <p className="settings-description">You can use STREAMLINE without an account. Create one to prepare for cross-device access and persistent workspace data.</p>
                <div className="settings-actions"><button className="button button-primary" onClick={() => openAuth('signup')}><UserPlus size={15}/> Create account</button><button className="button button-secondary" onClick={() => openAuth('signin')}><LogIn size={15}/> Sign in</button></div>
              </>}
            </section>
            <section className="panel settings-panel">
              <PanelHeader kicker="02 / LOCAL INTEGRATION" title="OBS WebSocket"/>
              <p className="settings-description">Connect to OBS Studio running on this computer. STREAMLINE communicates with OBS locally through its WebSocket server.</p>
              <div className={`connection-pill ${statusClass}`}><span className="status-dot"/>{statusLabel}</div>
              <div className="form-field">
                <label>WEBSOCKET ADDRESS</label>
                <input value={obsHost} onChange={e => setObsHost(e.target.value)} placeholder="ws://127.0.0.1:4455"/>
              </div>
              <div className="form-field">
                <label>SERVER PASSWORD <span className="optional-label">OPTIONAL IF AUTH DISABLED</span></label>
                <input type="password" value={obsPassword} onChange={e => setObsPassword(e.target.value)} placeholder="Enter your OBS WebSocket password" autoComplete="new-password"/>
              </div>
              <div className="settings-actions">
                <button className="button button-primary" disabled={obsState === 'connecting'} onClick={() => { localStorage.setItem('streamline-obs-host', obsHost); void connectOBS(); }}>
                  <Link2 size={15}/> {obsState === 'connected' ? 'Reconnect OBS' : obsState === 'connecting' ? 'Connecting...' : 'Connect to OBS'}
                </button>
                {obsState === 'connected' && <button className="button button-secondary" onClick={() => void disconnectOBS()}><Unplug size={15}/> Disconnect</button>}
              </div>
              {obsError && <div className="error-message settings-error">{obsError}</div>}
              <div className="setup-guide">
                <strong>Before connecting</strong>
                <ol>
                  <li>Open OBS Studio on this computer.</li>
                  <li>Go to <b>Tools → WebSocket Server Settings</b>.</li>
                  <li>Enable the WebSocket server and confirm the port (default 4455).</li>
                  <li>Set a password if authentication is enabled, then connect here.</li>
                </ol>
              </div>
            </section>
            <section className="panel settings-panel">
              <PanelHeader kicker="03 / PLATFORM INTEGRATION" title="Twitch account"/>

              <div className="integration-row">
                <div className="integration-logo twitch-logo"><Twitch size={20}/></div>
                <div className="integration-copy">
                  <strong>Twitch</strong>
                  <small>
                    {twitchStatus === 'connected' && twitchAccount
                      ? `Connected as @${twitchAccount.username}`
                      : 'Channel details, chat and audience metrics'}
                  </small>
                </div>

                {twitchStatus === 'connected' && (
                  <span className="connected-label"><Check size={12}/> CONNECTED</span>
                )}
                {twitchStatus === 'disconnected' && (
                  <span className="coming-soon">NOT CONNECTED</span>
                )}
                {twitchStatus === 'loading' && (
                  <span className="coming-soon">CHECKING...</span>
                )}
                {twitchStatus === 'error' && (
                  <span className="coming-soon">UNAVAILABLE</span>
                )}
              </div>

              {twitchStatus === 'connected' && twitchAccount ? (
                <>
                  <p className="settings-description">
                    Your Twitch account is securely connected to STREAMLINE.
                    Your authorization tokens are encrypted before storage.
                  </p>

                  <div className="settings-detail">
                    <span>TWITCH USERNAME</span>
                    <strong>@{twitchAccount.username}</strong>
                  </div>

                  <div className="settings-detail">
                    <span>TWITCH USER ID</span>
                    <strong>{twitchAccount.twitchUserId}</strong>
                  </div>

                  <div className="settings-actions">
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => void loadTwitchStatus()}
                      disabled={twitchBusy}
                    >
                      <RefreshCw size={15}/> Refresh status
                    </button>
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => void disconnectTwitch()}
                      disabled={twitchBusy}
                    >
                      <Unplug size={15}/>
                      {twitchBusy ? 'Disconnecting...' : 'Disconnect Twitch'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="settings-description">
                    Connect your Twitch channel to STREAMLINE using Twitch's
                    official OAuth authorization. Your account will be linked
                    securely to your personal workspace.
                  </p>

                  <div className="settings-actions">
                    <button
                      className="button button-primary"
                      type="button"
                      onClick={connectTwitch}
                      disabled={
                        twitchBusy ||
                        twitchStatus === 'loading' ||
                        authStatus !== 'authenticated'
                      }
                    >
                      <Twitch size={15}/>
                      {twitchBusy ? 'Connecting...' : 'Connect Twitch'}
                    </button>
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => void loadTwitchStatus()}
                      disabled={
                        twitchBusy ||
                        twitchStatus === 'loading' ||
                        authStatus !== 'authenticated'
                      }
                    >
                      <RefreshCw size={15}/> Refresh
                    </button>
                  </div>
                </>
              )}

              {twitchError && (
                <div className="error-message settings-error">{twitchError}</div>
              )}

              <div className="security-note">
                <ShieldCheck size={16}/>
                <span>
                  Twitch authentication is handled through a secure OAuth flow.
                  Access and refresh tokens are encrypted before storage.
                  Never expose your Twitch client secret.
                </span>
              </div>
            </section>
            <section className="panel settings-panel"><PanelHeader kicker="04 / WORKSPACE" title="Product configuration"/><div className="integration-row"><div className="integration-logo"><Zap size={19}/></div><div className="integration-copy"><strong>STREAMLINE {authStatus === 'authenticated' ? 'account' : 'guest'} profile</strong><small>{authStatus === 'authenticated' ? 'Authenticated account' : 'Preferences stored in this browser'}</small></div><span className="connected-label"><Check size={12}/> ACTIVE</span></div><div className="settings-divider"/><div className="settings-detail"><span>PRODUCT VERSION</span><strong>0.1.0 / FOUNDATION</strong></div><div className="settings-detail"><span>GENERATION ENGINE</span><strong>LOCAL / RULE-BASED</strong></div><div className="settings-detail"><span>DATA MODE</span><strong>{authStatus === 'authenticated' ? 'ACCOUNT SESSION / CLOUD SYNC PENDING' : 'GUEST / LOCAL BROWSER'}</strong></div></section>
          </div><FooterNote/>
        </>}
      </div>
    </main>

    {showCreateWorkspace && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !workspaceBusy) { setShowCreateWorkspace(false); setWorkspaceError(''); } }}>
      <div className="connect-modal workspace-modal" role="dialog" aria-modal="true" aria-labelledby="create-workspace-title">
        <div className="modal-heading">
          <div>
            <span className="eyebrow">WORKSPACE / NEW INSTANCE</span>
            <h2 id="create-workspace-title">Create a <em>workspace.</em></h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={() => { if (!workspaceBusy) { setShowCreateWorkspace(false); setWorkspaceError(''); } }} disabled={workspaceBusy}><X size={18}/></button>
        </div>
        <p className="workspace-modal-intro">Create a separate space for a channel, team or production setup. Your existing workspace stays unchanged.</p>
        <form onSubmit={event => { event.preventDefault(); void createWorkspace(); }}>
          <div className="form-field">
            <label htmlFor="workspace-name">WORKSPACE NAME</label>
            <input id="workspace-name" autoFocus value={workspaceName} onChange={event => { setWorkspaceName(event.target.value); if (workspaceError) setWorkspaceError(''); }} placeholder="e.g. Weekend streams" maxLength={48} minLength={2} required />
            <div className="workspace-modal-meta"><span>2 TO 48 CHARACTERS</span><span>{workspaceName.length}/48</span></div>
          </div>
          {workspaceError && <div className="error-message workspace-modal-error" role="alert">{workspaceError}</div>}
          <div className="workspace-modal-actions">
            <button className="button button-secondary" type="button" onClick={() => { setShowCreateWorkspace(false); setWorkspaceError(''); }} disabled={workspaceBusy}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={workspaceBusy || workspaceName.trim().length < 2}>
              {workspaceBusy ? 'CREATING...' : <><UserPlus size={15}/> Create workspace</>}
            </button>
          </div>
        </form>
        <div className="modal-footnote"><ShieldCheck size={13}/> You will become the owner of this workspace.</div>
      </div>
    </div>}

    {showAuth && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !authLoading) setShowAuth(false); }}>
      <div className="connect-modal auth-modal">
        <div className="modal-heading">
          <div><span className="eyebrow">STREAMLINE ACCOUNT</span><h2>{authMode === 'signup' ? <>Create your <em>account.</em></> : <>Welcome <em>back.</em></>}</h2></div>
          <button className="icon-button" onClick={() => setShowAuth(false)} disabled={authLoading}><X size={18}/></button>
        </div>
        <p>{authMode === 'signup' ? 'Create an account to prepare your workspace for access across devices.' : 'Sign in to access your STREAMLINE account.'}</p>
        <form onSubmit={handleAuthSubmit}>
          {authMode === 'signup' && <div className="form-field"><label>YOUR NAME</label><input value={authName} onChange={e => setAuthName(e.target.value)} placeholder="Your name" autoComplete="name" required minLength={2}/></div>}
          <div className="form-field"><label>EMAIL ADDRESS</label><input type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/></div>
          <div className="form-field"><label>PASSWORD</label><input type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} required minLength={8}/></div>
          {authError && <div className="error-message">{authError}</div>}
          {authMessage && <div className="auth-message">{authMessage}</div>}
          <button className="button button-primary auth-submit" type="submit" disabled={authLoading}>
            {authLoading ? 'PLEASE WAIT...' : authMode === 'signup' ? <><UserPlus size={15}/> Create account</> : <><LogIn size={15}/> Sign in</>}
          </button>
        </form>
        <div className="auth-switch">
          {authMode === 'signup' ? <>Already have an account? <button onClick={() => { setAuthMode('signin'); setAuthError(''); setAuthMessage(''); }}>Sign in</button></> : <>New to STREAMLINE? <button onClick={() => { setAuthMode('signup'); setAuthError(''); setAuthMessage(''); }}>Create an account</button></>}
        </div>
        <div className="modal-footnote"><ShieldCheck size={13}/> You can continue using STREAMLINE as a guest without signing in.</div>
      </div>
    </div>}

    {showConnect && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowConnect(false); }}><div className="connect-modal"><div className="modal-heading"><div><span className="eyebrow">LOCAL INTEGRATION / OBS</span><h2>{obsReconnectPrompt ? <>Reconnect your <em>studio.</em></> : <>Connect your <em>studio.</em></>}</h2></div><button className="icon-button" onClick={() => { setShowConnect(false); setObsReconnectPrompt(false); }}><X size={18}/></button></div><p>{obsReconnectPrompt ? 'STREAMLINE was connected to OBS before this page refreshed. Enter your OBS WebSocket password to restore the connection.' : 'Connect STREAMLINE to OBS Studio running on this computer.'}</p><div className="form-field"><label>WEBSOCKET ADDRESS</label><input value={obsHost} onChange={e => setObsHost(e.target.value)}/></div><div className="form-field"><label>PASSWORD</label><input type="password" value={obsPassword} onChange={e => setObsPassword(e.target.value)} placeholder="OBS WebSocket password"/></div>{obsError && <div className="error-message">{obsError}</div>}<div className="modal-actions"><button className="button button-secondary" onClick={() => { setShowConnect(false); setObsReconnectPrompt(false); }}>Cancel</button><button className="button button-primary" onClick={() => { localStorage.setItem('streamline-obs-host', obsHost); void connectOBS(); }}><Wifi size={15}/> {obsReconnectPrompt ? 'Reconnect' : 'Connect'}</button></div><div className="modal-footnote"><ShieldCheck size={13}/> Your OBS password is used for this local connection and is not uploaded to a server.</div></div></div>}
    {toast && <div className="toast"><Check size={15}/>{toast}</div>}
  </div>;
}

function Metric({ label, value, detail, icon: Icon, accent = '' }: { label: string; value: string; detail: string; icon: typeof Activity; accent?: string }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className="metric-icon"><Icon size={16}/></div></div><strong className={accent}>{value}</strong><small>{detail}</small></div>;
}
function PanelHeader({ kicker, title, action, onAction }: { kicker: string; title: string; action?: string; onAction?: () => void }) {
  return <div className="panel-header"><div><span className="eyebrow">{kicker}</span><h2>{title}</h2></div>{action && <button className="text-button" onClick={onAction}>{action} <ExternalLink size={12}/></button>}</div>;
}
function ToolRow({ icon: Icon, title, detail, onClick }: { icon: typeof Activity; title: string; detail: string; onClick: () => void }) {
  return <button className="tool-row" onClick={onClick}><div className="tool-icon"><Icon size={17}/></div><div><strong>{title}</strong><small>{detail}</small></div><ExternalLink size={14}/></button>;
}
function CheckItem({ label, done }: { label: string; done: boolean }) {
  return <div className="check-item"><span className={`check-box ${done ? 'checked' : ''}`}>{done && <Check size={12}/>}</span><span>{label}</span><small>{done ? 'READY' : 'PENDING'}</small></div>;
}
function EmptyState({ icon: Icon, title, text, onClick }: { icon: typeof Activity; title: string; text: string; onClick?: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={23}/></div><strong>{title}</strong><p>{text}</p>{onClick && <button className="text-button" onClick={onClick}>SET UP CONNECTION <ExternalLink size={12}/></button>}</div>;
}
function FooterNote() { return <footer className="page-footer"><span>STREAMLINE / CREATOR OPERATIONS</span><span>BUILT FOR THE WORK BEHIND THE STREAM <i>•</i> V0.1.0</span></footer>; }

function DotField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spacing = 26;
    const influenceRadius = 150;
    const pointer = { x: -1000, y: -1000, targetX: -1000, targetY: -1000 };
    let width = 0;
    let height = 0;
    let frame = 0;
    let dpr = 1;

    const draw = () => {
      context.clearRect(0, 0, width, height);
      const columns = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;

      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const baseX = column * spacing + 12;
          const baseY = row * spacing + 12;
          const dx = baseX - pointer.x;
          const dy = baseY - pointer.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const influence = reducedMotion ? 0 : Math.max(0, 1 - distance / influenceRadius);
          const force = influence * influence * 5;
          const angle = Math.atan2(dy, dx);
          const x = baseX + Math.cos(angle) * force;
          const y = baseY + Math.sin(angle) * force;
          const opacity = 0.30 + influence * 0.38;

          context.beginPath();
          context.arc(x, y, 1.05, 0, Math.PI * 2);
          context.fillStyle = `rgba(190, 169, 222, ${opacity})`;
          context.fill();
        }
      }
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const animate = () => {
      const dx = pointer.targetX - pointer.x;
      const dy = pointer.targetY - pointer.y;
      pointer.x += dx * 0.18;
      pointer.y += dy * 0.18;
      draw();

      if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
        frame = window.requestAnimationFrame(animate);
      } else {
        pointer.x = pointer.targetX;
        pointer.y = pointer.targetY;
        draw();
        frame = 0;
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      if (!frame) frame = window.requestAnimationFrame(animate);
    };

    const onPointerLeave = () => {
      pointer.targetX = -1000;
      pointer.targetY = -1000;
      if (!frame) frame = window.requestAnimationFrame(animate);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="dot-field" aria-hidden="true" />;
}

function CatBuddy() {
  const messages = [
    "Your aim called. It wants a second opinion.",
    "That was almost clean. I'll allow it.",
    "Go live. Your viewers have postponed enough.",
    "Missed that shot? The wall was acting suspicious.",
    "Drink water. You are not a cactus, streamer.",
    "Your bitrate is stable. Your decision-making? Pending.",
    "That was not a warm-up. That was a public rehearsal.",
    "Chat said 'one more game'. Chat is a terrible influence.",
    "The loading screen has seen more commitment than you.",
    "Your stream is live. Your excuses are not.",
    "Maybe check the minimap before filing a missing-person report.",
    "Bold strategy. Let's see if it survives contact with reality.",
    "You can blame lag after checking your settings. In that order.",
    "That clutch was so close it deserves its own documentary.",
    "Your chair has carried this stream. Show it some respect.",
    "Hydrate. Even your GPU gets better cooling than you.",
    "Stop tabbing out. The game is starting to miss you.",
    "The viewers are here. Try not to make this a training video.",
    "A little scuffed? Yes. Unrecoverable? Not even close.",
    "Queue again. Surely the next lobby has better judgement."
  ];
  const [mood, setMood] = useState(0);
  const [poked, setPoked] = useState(false);

  useEffect(() => {
    if (!poked) return;
    const timer = window.setTimeout(() => setPoked(false), 2400);
    return () => window.clearTimeout(timer);
  }, [poked, mood]);

  function pokeCat() {
    setMood(current => {
      if (messages.length < 2) return 0;
      let next = Math.floor(Math.random() * messages.length);
      while (next === current) next = Math.floor(Math.random() * messages.length);
      return next;
    });
    setPoked(true);
  }

  return <div className={`cat-buddy ${poked ? 'is-poked' : ''}`}>
    <div className="cat-message" aria-live="polite">{messages[mood]}</div>
    <button className="cat-poke" type="button" onClick={pokeCat} aria-label="Poke the motivational cat" title="Poke me">
      <span className="cat-walk"><svg className="cat-art" viewBox="0 0 64 64" role="img" aria-hidden="true" shapeRendering="crispEdges">
        <path className="pixel-cat-tail" d="M43 43h8v-6h6v-8h-6v5h-5v5h-3z"/>
        <path className="pixel-cat-body" d="M16 29h32v25h-5v5h-7v-5H26v5h-7v-5h-3z"/>
        <rect className="pixel-cat-leg pixel-cat-leg-a" x="19" y="49" width="8" height="11"/>
        <rect className="pixel-cat-leg pixel-cat-leg-b" x="37" y="49" width="8" height="11"/>
        <rect className="pixel-cat-leg pixel-cat-leg-a" x="21" y="50" width="8" height="10"/>
        <rect className="pixel-cat-leg pixel-cat-leg-b" x="38" y="50" width="8" height="10"/>
        <path className="pixel-cat-head" d="M14 17h6V9h8v5h12V9h8v8h5v23H14z"/>
        <rect className="pixel-cat-eye" x="24" y="25" width="4" height="5"/>
        <rect className="pixel-cat-eye" x="39" y="25" width="4" height="5"/>
        <path className="pixel-cat-nose" d="M32 32h3v3h-3z"/>
        <path className="pixel-cat-mouth" d="M33 35v3h-4m4-3v3h4"/>
      </svg></span>
      <span className="cat-poke-orb"/>
      <span className="cat-hint">POKE ME</span>
    </button>
  </div>;
}
