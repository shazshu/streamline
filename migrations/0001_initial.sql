-- STREAMLINE multi-tenant foundation
-- Store OAuth access and refresh tokens only as application-encrypted ciphertext.
-- Never write raw provider tokens to this database.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
  invited_at TEXT,
  joined_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (workspace_id, user_id),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_workspace_members_user
  ON workspace_members(user_id, workspace_id);

CREATE TABLE IF NOT EXISTS connected_accounts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('twitch')),
  provider_user_id TEXT NOT NULL,
  provider_username TEXT NOT NULL,
  access_token_ciphertext TEXT NOT NULL,
  refresh_token_ciphertext TEXT,
  token_expires_at TEXT,
  scopes_json TEXT NOT NULL DEFAULT '[]',
  connected_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (workspace_id, provider, provider_user_id),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (connected_by_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_connected_accounts_workspace
  ON connected_accounts(workspace_id, provider);

CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('twitch')),
  user_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_verifier_ciphertext TEXT,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_oauth_states_expiry
  ON oauth_states(expires_at);

CREATE TABLE IF NOT EXISTS stream_sessions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  connected_account_id TEXT,
  platform TEXT NOT NULL CHECK (platform IN ('twitch', 'local_obs')),
  external_broadcast_id TEXT,
  title TEXT,
  category_name TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  peak_viewers INTEGER CHECK (peak_viewers IS NULL OR peak_viewers >= 0),
  average_viewers REAL CHECK (average_viewers IS NULL OR average_viewers >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (connected_account_id) REFERENCES connected_accounts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_stream_sessions_workspace_started
  ON stream_sessions(workspace_id, started_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_stream_sessions_external_broadcast
  ON stream_sessions(platform, external_broadcast_id)
  WHERE external_broadcast_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS stream_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  viewer_count INTEGER CHECK (viewer_count IS NULL OR viewer_count >= 0),
  bitrate_kbps REAL CHECK (bitrate_kbps IS NULL OR bitrate_kbps >= 0),
  output_fps REAL CHECK (output_fps IS NULL OR output_fps >= 0),
  dropped_frames INTEGER CHECK (dropped_frames IS NULL OR dropped_frames >= 0),
  FOREIGN KEY (session_id) REFERENCES stream_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_stream_metrics_session_time
  ON stream_metrics(session_id, recorded_at);

CREATE TABLE IF NOT EXISTS workspace_settings (
  workspace_id TEXT NOT NULL,
  setting_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (workspace_id, setting_key),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);
