export type Page = 'overview' | 'producer' | 'production' | 'streamdeck' | 'analytics' | 'settings';
export type ObsState = 'disconnected' | 'connecting' | 'connected' | 'error';
export type StreamPhase = 'idle' | 'starting' | 'live' | 'stopping';
export type AuthStatus = 'loading' | 'guest' | 'authenticated';
export type Theme = 'dark' | 'light';
export type Notify = (message: string, tone?: 'ok' | 'error') => void;

export type AuthUser = { id: string; name: string; email: string; image?: string | null; emailVerified: boolean };
export type Workspace = { id: string; name: string; slug: string; role: string; created_at?: string };

export type TwitchConnection = {
  id: string;
  twitchUserId: string;
  username: string;
  tokenExpiresAt: string | null;
  scopes: string[];
  connectedAt: string;
  updatedAt: string;
};
export type TwitchStatus = 'loading' | 'connected' | 'disconnected' | 'error';
export type TwitchLiveStatus = 'idle' | 'loading' | 'loaded' | 'error';
export type TwitchLiveData = {
  connected: boolean;
  channel: { id: string; login: string; displayName: string; profileImageUrl: string | null };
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

export type SceneItem = {
  sceneName: string;
  sceneItemId: number;
  sourceName: string;
  sourceUuid?: string;
  sourceType?: string;
  enabled: boolean;
  locked: boolean;
};
export type AudioSource = { inputName: string; inputKind?: string; muted: boolean; volumeMul: number; volumeDb: number };

export type StreamStats = {
  fps: number;
  dropped: number;
  total: number;
  /** Kilobits per second, measured from the bytes OBS reports. Null until two samples exist. */
  bitrate: number | null;
  /** Stream time in ms at the moment of `sampledAt`. */
  durationMs: number;
  sampledAt: number;
};
