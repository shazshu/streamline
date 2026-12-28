
import { createAuth, createAuthOptions } from "./auth";
import { getMigrations } from "better-auth/db/migration";
import { RELAY_PROTOCOL, createTicket, readTicket, type ObsRelay } from "./relay";
import { readBrief, writeStreamCopy } from "./producer";

export { ObsRelay } from "./relay";

interface Env {
  ALLOWED_ORIGINS?: string;
  DB: D1Database;
  AI: Ai;
  RELAY: DurableObjectNamespace<ObsRelay>;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  MIGRATION_SECRET: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  TWITCH_CLIENT_ID: string;
  TWITCH_CLIENT_SECRET: string;
  TWITCH_TOKEN_ENCRYPTION_KEY: string;
  TWITCH_REDIRECT_URI?: string;
}

interface TwitchTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string[];
  token_type: string;
}

interface TwitchValidatedToken {
  client_id: string;
  login: string;
  scopes: string[];
  user_id: string;
  expires_in: number;
}

interface TwitchUser {
  id: string;
  login: string;
  display_name: string;
  profile_image_url?: string;
}

interface TwitchStream {
  id: string;
  user_id: string;
  user_login: string;
  user_name: string;
  game_id: string;
  game_name: string;
  type: string;
  title: string;
  viewer_count: number;
  started_at: string;
  language: string;
  thumbnail_url: string;
  is_mature: boolean;
}

interface OAuthState {
  state_hash: string;
  provider: string;
  user_id: string;
  workspace_id: string;
  redirect_uri: string;
  expires_at: string;
  consumed_at: string | null;
}

interface TwitchConnectedAccount {
  id: string;
  provider_user_id: string;
  provider_username: string;
  access_token_ciphertext: string;
  refresh_token_ciphertext: string | null;
  token_expires_at: string | null;
}

const API_PREFIX = "/api/v1";
const AUTH_PREFIX = "/api/auth";
const MIGRATION_PREVIEW_PATH = "/__dev/migration-preview";
const DEFAULT_DEVELOPMENT_ORIGIN = "http://localhost:5173";
const DEFAULT_TWITCH_REDIRECT_URI =
  "http://localhost:8787/api/v1/integrations/twitch/callback";

const TWITCH_CONNECT_PATH =
  `${API_PREFIX}/integrations/twitch/connect`;
const TWITCH_CALLBACK_PATH =
  `${API_PREFIX}/integrations/twitch/callback`;
const TWITCH_STATUS_PATH =
  `${API_PREFIX}/integrations/twitch/status`;
const TWITCH_DISCONNECT_PATH =
  `${API_PREFIX}/integrations/twitch/disconnect`;
const TWITCH_LIVE_PATH =
  `${API_PREFIX}/integrations/twitch/live`;
const PRODUCER_PATH = `${API_PREFIX}/producer/write`;
const AI_WRITES_PER_DAY = 40;
const REMOTE_TICKET_PATH = `${API_PREFIX}/remote/ticket`;
const REMOTE_SOCKET_PATH = `${API_PREFIX}/remote/socket`;
const TWITCH_CHANNEL_PATH =
  `${API_PREFIX}/integrations/twitch/channel`;
/** The only permission requested: change the channel's title, category and tags. */
const TWITCH_CHANNEL_SCOPE = "channel:manage:broadcast";
const WORKSPACES_PATH = `${API_PREFIX}/workspaces`;

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function allowedOrigins(env: Env): Set<string> {
  const configured = env.ALLOWED_ORIGINS
    ?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return new Set(
    configured?.length
      ? configured
      : [DEFAULT_DEVELOPMENT_ORIGIN],
  );
}

function addCorsHeaders(headers: Headers, origin: string): void {
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Vary", "Origin");
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  requestId: string,
  origin?: string,
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Request-Id": requestId,
  });

  if (origin) addCorsHeaders(headers, origin);

  return new Response(
    JSON.stringify({
      ...body,
      meta: {
        requestId,
        timestamp: new Date().toISOString(),
      },
    }),
    { status, headers },
  );
}

function errorResponse(
  code: string,
  message: string,
  status: number,
  requestId: string,
  origin?: string,
): Response {
  return jsonResponse(
    { error: { code, message } },
    status,
    requestId,
    origin,
  );
}

function redirectResponse(url: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: url,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function frontendRedirect(env: Env, result: string): string {
  const origin = [...allowedOrigins(env)][0] ??
    DEFAULT_DEVELOPMENT_ORIGIN;

  const url = new URL("/", origin);
  url.searchParams.set("twitch", result);
  return url.toString();
}

function twitchRedirectUri(env: Env): string {
  return env.TWITCH_REDIRECT_URI?.trim() ||
    DEFAULT_TWITCH_REDIRECT_URI;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";

  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(
      ...bytes.subarray(i, i + 0x8000),
    );
  }

  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);

  return Uint8Array.from(
    binary,
    (character) => character.charCodeAt(0),
  );
}

function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      "TWITCH_TOKEN_ENCRYPTION_KEY must be 64 hexadecimal characters.",
    );
  }

  const bytes = new Uint8Array(32);

  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }

  return bytes;
}

// Convert typed arrays to a definite ArrayBuffer for Web Crypto.
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

async function encryptToken(
  plaintext: string,
  hexKey: string,
): Promise<string> {
  const keyBytes = hexToBytes(hexKey);

  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(keyBytes),
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));

  const ciphertext = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
    },
    key,
    toArrayBuffer(new TextEncoder().encode(plaintext)),
  );

  return [
    bytesToBase64(iv),
    bytesToBase64(new Uint8Array(ciphertext)),
  ].join(".");
}

async function decryptToken(
  encrypted: string,
  hexKey: string,
): Promise<string> {
  const [ivPart, ciphertextPart] = encrypted.split(".");

  if (!ivPart || !ciphertextPart) {
    throw new Error("Invalid encrypted token format.");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(hexToBytes(hexKey)),
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );

  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(base64ToBytes(ivPart)),
    },
    key,
    toArrayBuffer(base64ToBytes(ciphertextPart)),
  );

  return new TextDecoder().decode(plaintext);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    toArrayBuffer(new TextEncoder().encode(value)),
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function getAuthenticatedUser(
  request: Request,
  env: Env,
): Promise<{ id: string; name: string } | null> {
  const auth = createAuth(env);

  const result = await auth.api.getSession({
    headers: request.headers,
  });

  if (!result?.user?.id) return null;

  return {
    id: result.user.id,
    name: result.user.name ?? "Creator",
  };
}

async function getWorkspaceForRequest(
  request: Request,
  userId: string,
  env: Env,
): Promise<string | null> {
  const requestUrl = new URL(request.url);
  const requestedId =
    request.headers.get("X-Workspace-Id")?.trim() ||
    requestUrl.searchParams.get("workspaceId")?.trim();
  const workspaceId = requestedId || `personal_${userId}`;

  const membership = await env.DB.prepare(`
    SELECT workspace_id
    FROM workspace_members
    WHERE workspace_id = ? AND user_id = ?
    LIMIT 1
  `).bind(workspaceId, userId).first<{ workspace_id: string }>();

  return membership?.workspace_id ?? null;
}

async function listWorkspaces(request: Request, env: Env): Promise<Response> {
  const requestId = crypto.randomUUID();
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse("UNAUTHORIZED", "Sign in to view your workspaces.", 401, requestId);

  const result = await env.DB.prepare(`
    SELECT w.id, w.name, w.slug, wm.role, w.created_at
    FROM workspaces w
    INNER JOIN workspace_members wm ON wm.workspace_id = w.id
    WHERE wm.user_id = ?
    ORDER BY CASE WHEN w.id = ? THEN 0 ELSE 1 END, w.created_at ASC
  `).bind(user.id, `personal_${user.id}`).all<{ id: string; name: string; slug: string; role: string; created_at: string }>();

  return jsonResponse({ data: { workspaces: result.results ?? [] } }, 200, requestId);
}

async function createWorkspace(request: Request, env: Env): Promise<Response> {
  const requestId = crypto.randomUUID();
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse("UNAUTHORIZED", "Sign in to create a workspace.", 401, requestId);

  let body: { name?: unknown };
  try { body = await request.json() as { name?: unknown }; }
  catch { return errorResponse("INVALID_JSON", "Provide a valid JSON request body.", 400, requestId); }

  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 48) {
    return errorResponse("INVALID_WORKSPACE_NAME", "Workspace names must be between 2 and 48 characters.", 400, requestId);
  }

  const id = crypto.randomUUID();
  const baseSlug = name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "workspace";
  const slug = `${baseSlug}-${id.slice(0, 8)}`;

  await env.DB.batch([
    env.DB.prepare(`INSERT INTO workspaces (id, name, slug, created_by_user_id) VALUES (?, ?, ?, ?)`).bind(id, name, slug, user.id),
    env.DB.prepare(`INSERT INTO workspace_members (workspace_id, user_id, role, joined_at) VALUES (?, ?, 'owner', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`).bind(id, user.id),
  ]);

  return jsonResponse({ data: { workspace: { id, name, slug, role: "owner" } } }, 201, requestId);
}

async function startTwitchConnection(
  request: Request,
  env: Env,
): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);

  if (!user) {
    return errorResponse(
      "UNAUTHORIZED",
      "Sign in to STREAMLINE before connecting Twitch.",
      401,
      crypto.randomUUID(),
    );
  }

  if (
    !env.TWITCH_CLIENT_ID ||
    !env.TWITCH_CLIENT_SECRET ||
    !env.TWITCH_TOKEN_ENCRYPTION_KEY
  ) {
    return errorResponse(
      "TWITCH_CONFIGURATION_MISSING",
      "Twitch integration is not configured.",
      503,
      crypto.randomUUID(),
    );
  }

  const workspaceId = await getWorkspaceForRequest(request, user.id, env);

  if (!workspaceId) {
    return errorResponse(
      "WORKSPACE_NOT_FOUND",
      "Your personal STREAMLINE workspace could not be found.",
      404,
      crypto.randomUUID(),
    );
  }

  const state = bytesToBase64(
    crypto.getRandomValues(new Uint8Array(32)),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");

  const stateHash = await sha256(state);
  const redirectUri = twitchRedirectUri(env);
  const expiresAt = new Date(
    Date.now() + OAUTH_STATE_TTL_MS,
  ).toISOString();

  await env.DB.prepare(`
    INSERT INTO oauth_states (
      state_hash,
      provider,
      user_id,
      workspace_id,
      redirect_uri,
      code_verifier_ciphertext,
      expires_at
    )
    VALUES (?, 'twitch', ?, ?, ?, NULL, ?)
  `)
    .bind(
      stateHash,
      user.id,
      workspaceId,
      redirectUri,
      expiresAt,
    )
    .run();

  const authorizeUrl = new URL(
    "https://id.twitch.tv/oauth2/authorize",
  );

  authorizeUrl.searchParams.set("client_id", env.TWITCH_CLIENT_ID);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("scope", TWITCH_CHANNEL_SCOPE);
  authorizeUrl.searchParams.set("state", state);

  // Fetch-based callers need the authorization URL as JSON so the
  // browser can keep the Better Auth session on this API request.
  // The actual Twitch authorization still happens as a top-level redirect.
  if (request.headers.get("Accept")?.includes("application/json")) {
    return jsonResponse(
      { data: { authorizationUrl: authorizeUrl.toString() } },
      200,
      crypto.randomUUID(),
    );
  }

  return redirectResponse(authorizeUrl.toString());
}

async function exchangeTwitchCode(
  code: string,
  redirectUri: string,
  env: Env,
): Promise<TwitchTokenResponse> {
  const response = await fetch(
    "https://id.twitch.tv/oauth2/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: env.TWITCH_CLIENT_ID,
        client_secret: env.TWITCH_CLIENT_SECRET,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    },
  );

  if (!response.ok) {
    throw new Error("Twitch authorization-code exchange failed.");
  }

  return await response.json() as TwitchTokenResponse;
}

async function validateTwitchToken(
  accessToken: string,
  env: Env,
): Promise<TwitchValidatedToken> {
  const response = await fetch(
    "https://id.twitch.tv/oauth2/validate",
    {
      headers: {
        Authorization: `OAuth ${accessToken}`,
      },
    },
  );

  if (!response.ok) {
    throw new Error("Twitch access-token validation failed.");
  }

  const validated =
    await response.json() as TwitchValidatedToken;

  if (validated.client_id !== env.TWITCH_CLIENT_ID) {
    throw new Error(
      "The Twitch token belongs to a different application.",
    );
  }

  return validated;
}

async function getTwitchUser(
  accessToken: string,
  env: Env,
): Promise<TwitchUser> {
  const response = await fetch(
    "https://api.twitch.tv/helix/users",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Client-Id": env.TWITCH_CLIENT_ID,
      },
    },
  );

  if (!response.ok) {
    throw new Error("Could not retrieve the Twitch profile.");
  }

  const result = await response.json() as {
    data?: TwitchUser[];
  };

  const user = result.data?.[0];

  if (!user?.id || !user.login) {
    throw new Error("Twitch returned an invalid user profile.");
  }

  return user;
}

/**
 * Returns a valid Twitch access token, refreshing it when it is expired
 * or will expire within the next 60 seconds. Tokens remain encrypted in D1.
 */
async function getValidTwitchAccessToken(
  workspaceId: string,
  env: Env,
): Promise<{
  accessToken: string;
  account: TwitchConnectedAccount;
}> {
  const account = await env.DB.prepare(`
    SELECT
      id,
      provider_user_id,
      provider_username,
      access_token_ciphertext,
      refresh_token_ciphertext,
      token_expires_at
    FROM connected_accounts
    WHERE workspace_id = ?
      AND provider = 'twitch'
    ORDER BY updated_at DESC
    LIMIT 1
  `)
    .bind(workspaceId)
    .first<TwitchConnectedAccount>();

  if (!account) {
    throw new Error("No Twitch account is connected.");
  }

  const expiry = account.token_expires_at
    ? new Date(account.token_expires_at).getTime()
    : 0;

  if (Number.isFinite(expiry) && expiry > Date.now() + 60_000) {
    const accessToken = await decryptToken(
      account.access_token_ciphertext,
      env.TWITCH_TOKEN_ENCRYPTION_KEY,
    );
    return { accessToken, account };
  }

  if (!account.refresh_token_ciphertext) {
    throw new Error("Twitch token expired. Reconnect Twitch.");
  }

  const refreshToken = await decryptToken(
    account.refresh_token_ciphertext,
    env.TWITCH_TOKEN_ENCRYPTION_KEY,
  );

  const response = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.TWITCH_CLIENT_ID,
      client_secret: env.TWITCH_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    // A parallel request may already have rotated the refresh token.
    const latest = await env.DB.prepare(`
      SELECT id, provider_user_id, provider_username,
        access_token_ciphertext, refresh_token_ciphertext, token_expires_at
      FROM connected_accounts
      WHERE id = ? AND workspace_id = ?
      LIMIT 1
    `).bind(account.id, workspaceId).first<TwitchConnectedAccount>();

    const latestExpiry = latest?.token_expires_at
      ? new Date(latest.token_expires_at).getTime()
      : 0;

    if (
      latest &&
      latest.access_token_ciphertext !== account.access_token_ciphertext &&
      Number.isFinite(latestExpiry) &&
      latestExpiry > Date.now() + 60_000
    ) {
      return {
        accessToken: await decryptToken(
          latest.access_token_ciphertext,
          env.TWITCH_TOKEN_ENCRYPTION_KEY,
        ),
        account: latest,
      };
    }

    throw new Error("Twitch rejected token refresh. Reconnect Twitch if necessary.");
  }

  const refreshed = await response.json() as TwitchTokenResponse;
  if (
    !refreshed.access_token ||
    !Number.isFinite(refreshed.expires_in) ||
    refreshed.expires_in <= 0
  ) {
    throw new Error("Twitch returned an invalid refreshed token.");
  }

  const accessCiphertext = await encryptToken(
    refreshed.access_token,
    env.TWITCH_TOKEN_ENCRYPTION_KEY,
  );
  const refreshCiphertext = refreshed.refresh_token
    ? await encryptToken(
        refreshed.refresh_token,
        env.TWITCH_TOKEN_ENCRYPTION_KEY,
      )
    : account.refresh_token_ciphertext;
  const newExpiry = new Date(
    Date.now() + refreshed.expires_in * 1000,
  ).toISOString();

  const update = await env.DB.prepare(`
    UPDATE connected_accounts
    SET access_token_ciphertext = ?,
        refresh_token_ciphertext = ?,
        token_expires_at = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND workspace_id = ?
      AND token_expires_at IS ?
  `).bind(
    accessCiphertext,
    refreshCiphertext,
    newExpiry,
    account.id,
    workspaceId,
    account.token_expires_at,
  ).run();

  if (update.meta.changes === 1) {
    return {
      accessToken: refreshed.access_token,
      account: {
        ...account,
        access_token_ciphertext: accessCiphertext,
        refresh_token_ciphertext: refreshCiphertext,
        token_expires_at: newExpiry,
      },
    };
  }

  const latest = await env.DB.prepare(`
    SELECT id, provider_user_id, provider_username,
      access_token_ciphertext, refresh_token_ciphertext, token_expires_at
    FROM connected_accounts
    WHERE id = ? AND workspace_id = ?
    LIMIT 1
  `).bind(account.id, workspaceId).first<TwitchConnectedAccount>();

  const latestExpiry = latest?.token_expires_at
    ? new Date(latest.token_expires_at).getTime()
    : 0;

  if (latest && Number.isFinite(latestExpiry) && latestExpiry > Date.now() + 60_000) {
    return {
      accessToken: await decryptToken(
        latest.access_token_ciphertext,
        env.TWITCH_TOKEN_ENCRYPTION_KEY,
      ),
      account: latest,
    };
  }

  throw new Error("Twitch token changed during refresh. Retry the request.");
}

async function getTwitchLiveAnalytics(
  request: Request,
  env: Env,
): Promise<Response> {
  const requestId = crypto.randomUUID();
  const user = await getAuthenticatedUser(request, env);

  if (!user) {
    return errorResponse(
      "UNAUTHORIZED",
      "Sign in to view Twitch live analytics.",
      401,
      requestId,
    );
  }

  const workspaceId = await getWorkspaceForRequest(request, user.id, env);
  if (!workspaceId) {
    return errorResponse(
      "WORKSPACE_NOT_FOUND",
      "Your personal workspace could not be found.",
      404,
      requestId,
    );
  }

  try {
    const { accessToken, account } = await getValidTwitchAccessToken(
      workspaceId,
      env,
    );

    const headers = {
      Authorization: `Bearer ${accessToken}`,
      "Client-Id": env.TWITCH_CLIENT_ID,
    };

    const [profileResponse, streamResponse] = await Promise.all([
      fetch("https://api.twitch.tv/helix/users", { headers }),
      fetch(
        `https://api.twitch.tv/helix/streams?user_id=${encodeURIComponent(account.provider_user_id)}`,
        { headers },
      ),
    ]);

    if (!profileResponse.ok || !streamResponse.ok) {
      return errorResponse(
        "TWITCH_API_FAILED",
        "Twitch could not provide live channel information.",
        502,
        requestId,
      );
    }

    const profileResult = await profileResponse.json() as {
      data?: TwitchUser[];
    };
    const streamResult = await streamResponse.json() as {
      data?: TwitchStream[];
    };

    const profile = profileResult.data?.[0];
    const stream = streamResult.data?.[0] ?? null;

    if (!profile) {
      return errorResponse(
        "TWITCH_PROFILE_NOT_FOUND",
        "The connected Twitch profile could not be found.",
        502,
        requestId,
      );
    }

    return jsonResponse(
      {
        data: {
          connected: true,
          channel: {
            id: profile.id,
            login: profile.login,
            displayName: profile.display_name,
            profileImageUrl: profile.profile_image_url ?? null,
          },
          stream: stream
            ? {
                live: true,
                id: stream.id,
                title: stream.title,
                gameId: stream.game_id,
                gameName: stream.game_name,
                viewerCount: stream.viewer_count,
                startedAt: stream.started_at,
                language: stream.language,
                thumbnailUrl: stream.thumbnail_url,
                mature: stream.is_mature,
              }
            : {
                live: false,
                id: null,
                title: null,
                gameId: null,
                gameName: null,
                viewerCount: 0,
                startedAt: null,
                language: null,
                thumbnailUrl: null,
                mature: null,
              },
          fetchedAt: new Date().toISOString(),
        },
      },
      200,
      requestId,
    );
  } catch (error) {
    console.error(
      "Could not retrieve Twitch live analytics:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return errorResponse(
      "TWITCH_LIVE_ANALYTICS_FAILED",
      error instanceof Error
        ? error.message
        : "Could not retrieve Twitch live analytics.",
      502,
      requestId,
    );
  }
}

interface TwitchCategory {
  id: string;
  name: string;
}

const comparableName = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");

/** Finds a category by its exact name, ignoring case and punctuation. Never guesses. */
async function findTwitchCategory(
  name: string,
  headers: Record<string, string>,
): Promise<TwitchCategory | null> {
  const wanted = comparableName(name);
  if (!wanted) return null;

  const lookups = [
    `https://api.twitch.tv/helix/games?name=${encodeURIComponent(name)}`,
    `https://api.twitch.tv/helix/search/categories?first=50&query=${encodeURIComponent(name)}`,
  ];

  for (const lookup of lookups) {
    const response = await fetch(lookup, { headers });
    if (!response.ok) continue;
    const result = await response.json() as { data?: TwitchCategory[] };
    const match = result.data?.find((item) => comparableName(item.name) === wanted);
    if (match) return match;
  }

  return null;
}

/** Writes the title, category and tags to the connected Twitch channel. */
async function updateTwitchChannel(
  request: Request,
  env: Env,
): Promise<Response> {
  const requestId = crypto.randomUUID();
  const fail = (code: string, message: string, status: number) =>
    errorResponse(code, message, status, requestId);

  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return fail("UNAUTHORIZED", "Sign in to update your Twitch channel.", 401);
  }

  const workspaceId = await getWorkspaceForRequest(request, user.id, env);
  if (!workspaceId) {
    return fail("WORKSPACE_NOT_FOUND", "Your workspace could not be found.", 404);
  }

  const body = await request.json().catch(() => null) as {
    title?: unknown;
    category?: unknown;
    tags?: unknown;
  } | null;

  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const category = typeof body?.category === "string" ? body.category.trim() : "";
  const tags = body?.tags ?? [];

  if (!title || [...title].length > 140) {
    return fail("INVALID_TITLE", "A Twitch title needs 1 to 140 characters.", 400);
  }
  if (category.length > 140) {
    return fail("INVALID_CATEGORY", "That category name is too long.", 400);
  }
  if (
    !Array.isArray(tags) ||
    tags.length > 10 ||
    tags.some((tag) => typeof tag !== "string" || !/^[\p{L}\p{N}]{1,25}$/u.test(tag))
  ) {
    return fail("INVALID_TAGS", "Use up to 10 tags of 25 letters or numbers, without spaces.", 400);
  }

  const permission = () => fail(
    "TWITCH_PERMISSION_REQUIRED",
    "Twitch needs your permission before STREAMLINE can change your stream title.",
    403,
  );

  const { accessToken, account } = await getValidTwitchAccessToken(workspaceId, env);
  const stored = await env.DB.prepare(`
    SELECT scopes_json FROM connected_accounts WHERE id = ? AND workspace_id = ? LIMIT 1
  `).bind(account.id, workspaceId).first<{ scopes_json: string }>();

  if (!(JSON.parse(stored?.scopes_json || "[]") as string[]).includes(TWITCH_CHANNEL_SCOPE)) {
    return permission();
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Client-Id": env.TWITCH_CLIENT_ID,
  };
  const channelUrl =
    `https://api.twitch.tv/helix/channels?broadcaster_id=${encodeURIComponent(account.provider_user_id)}`;
  const match = category ? await findTwitchCategory(category, headers) : null;

  const update = await fetch(channelUrl, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ title, tags, ...(match ? { game_id: match.id } : {}) }),
  });

  if (!update.ok) {
    const detail = await update.json().catch(() => null) as { message?: string } | null;
    console.error("Twitch channel update failed:", update.status, detail?.message ?? "");
    if (update.status === 401 || update.status === 403) return permission();
    if (update.status === 429) {
      return fail("TWITCH_RATE_LIMITED", "Twitch is receiving too many changes. Try again in a minute.", 429);
    }
    return fail(
      "TWITCH_UPDATE_REJECTED",
      update.status === 400 && detail?.message
        ? `Twitch did not accept this: ${detail.message}`
        : "Twitch could not save the change. Try again.",
      502,
    );
  }

  // Report what Twitch now holds, not what was asked for.
  const check = await fetch(channelUrl, { headers });
  const saved = check.ok
    ? (await check.json() as { data?: { title: string; game_name: string; tags?: string[] }[] }).data?.[0]
    : undefined;

  return jsonResponse(
    {
      data: {
        title: saved?.title ?? title,
        category: saved?.game_name ?? match?.name ?? null,
        categoryFound: category ? Boolean(match) : null,
        tags: saved?.tags ?? tags,
        updatedAt: new Date().toISOString(),
      },
    },
    200,
    requestId,
  );
}

/** Writes titles, a description and tags for the stream the person described. */
async function writeStreamPackage(request: Request, env: Env): Promise<Response> {
  const requestId = crypto.randomUUID();
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return errorResponse("UNAUTHORIZED", "Sign in to write with AI.", 401, requestId);
  }
  const brief = readBrief(await request.json().catch(() => null));
  if (!brief) {
    return errorResponse("INVALID_BRIEF", "Choose a game and a vibe first.", 400, requestId);
  }
  const relay = env.RELAY.get(env.RELAY.idFromName(user.id));
  if (!await relay.takeAiWrite(AI_WRITES_PER_DAY)) {
    return errorResponse("AI_LIMIT_REACHED", "You have used today's AI writes. They start again tomorrow.", 429, requestId);
  }
  const copy = await writeStreamCopy(env.AI as never, brief);
  if (!copy) {
    return errorResponse("AI_UNAVAILABLE", "The AI writer is busy right now.", 503, requestId);
  }
  return jsonResponse({ data: copy }, 200, requestId);
}

/** Gives a signed-in device a pass to join its own account's relay. */
async function issueRelayTicket(request: Request, env: Env): Promise<Response> {
  const requestId = crypto.randomUUID();
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return errorResponse("UNAUTHORIZED", "Sign in to use OBS from another device.", 401, requestId);
  }
  const body = await request.json().catch(() => null) as { role?: unknown } | null;
  if (body?.role !== "host" && body?.role !== "remote") {
    return errorResponse("INVALID_ROLE", "Choose host or remote.", 400, requestId);
  }
  const ticket = await createTicket(user.id, body.role, env.BETTER_AUTH_SECRET);
  return jsonResponse({ data: { ticket } }, 200, requestId);
}

/** Hands the connection to the account's relay. The ticket decides which one, never the caller. */
async function openRelaySocket(request: Request, env: Env, requestId: string): Promise<Response> {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return errorResponse("UPGRADE_REQUIRED", "This endpoint only accepts WebSocket connections.", 426, requestId);
  }
  const [protocol, ticket] = (request.headers.get("Sec-WebSocket-Protocol") ?? "")
    .split(",").map((part) => part.trim());
  const pass = protocol === RELAY_PROTOCOL && ticket
    ? await readTicket(ticket, env.BETTER_AUTH_SECRET)
    : null;
  if (!pass) {
    return errorResponse("INVALID_TICKET", "This connection pass is not valid. Try again.", 401, requestId);
  }
  const relay = env.RELAY.get(env.RELAY.idFromName(pass.userId));
  return relay.fetch(new Request("https://relay/socket", {
    headers: { Upgrade: "websocket", "X-Relay-Role": pass.role },
  }));
}

async function handleTwitchCallback(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const providerError = url.searchParams.get("error");

  if (providerError) {
    return redirectResponse(
      frontendRedirect(env, "authorization_denied"),
    );
  }

  if (!code || !state) {
    return redirectResponse(
      frontendRedirect(env, "invalid_callback"),
    );
  }

  try {
    const stateHash = await sha256(state);

    const storedState = await env.DB.prepare(`
      SELECT
        state_hash,
        provider,
        user_id,
        workspace_id,
        redirect_uri,
        expires_at,
        consumed_at
      FROM oauth_states
      WHERE state_hash = ?
        AND provider = 'twitch'
        AND consumed_at IS NULL
        AND expires_at > ?
      LIMIT 1
    `)
      .bind(stateHash, new Date().toISOString())
      .first<OAuthState>();

    if (!storedState) {
      return redirectResponse(
        frontendRedirect(env, "invalid_or_expired_state"),
      );
    }

    const membership = await env.DB.prepare(`
      SELECT 1 AS member
      FROM workspace_members
      WHERE workspace_id = ? AND user_id = ?
      LIMIT 1
    `).bind(storedState.workspace_id, storedState.user_id).first<{ member: number }>();

    if (!membership) {
      return redirectResponse(frontendRedirect(env, "invalid_or_expired_state"));
    }

    const consumed = await env.DB.prepare(`
      UPDATE oauth_states
      SET consumed_at = ?
      WHERE state_hash = ?
        AND consumed_at IS NULL
        AND expires_at > ?
    `)
      .bind(
        new Date().toISOString(),
        stateHash,
        new Date().toISOString(),
      )
      .run();

    if (consumed.meta.changes !== 1) {
      return redirectResponse(
        frontendRedirect(env, "invalid_or_expired_state"),
      );
    }

    const tokenResponse = await exchangeTwitchCode(
      code,
      storedState.redirect_uri,
      env,
    );

    const validated = await validateTwitchToken(
      tokenResponse.access_token,
      env,
    );

    const twitchUser = await getTwitchUser(
      tokenResponse.access_token,
      env,
    );

    if (validated.user_id !== twitchUser.id) {
      throw new Error(
        "Twitch identity validation did not match the profile.",
      );
    }

    const accessTokenCiphertext = await encryptToken(
      tokenResponse.access_token,
      env.TWITCH_TOKEN_ENCRYPTION_KEY,
    );

    const refreshTokenCiphertext =
      tokenResponse.refresh_token
        ? await encryptToken(
            tokenResponse.refresh_token,
            env.TWITCH_TOKEN_ENCRYPTION_KEY,
          )
        : null;

    const connectedAccountId = crypto.randomUUID();

    const tokenExpiresAt = new Date(
      Date.now() + tokenResponse.expires_in * 1000,
    ).toISOString();

    await env.DB.prepare(`
      INSERT INTO connected_accounts (
        id,
        workspace_id,
        provider,
        provider_user_id,
        provider_username,
        access_token_ciphertext,
        refresh_token_ciphertext,
        token_expires_at,
        scopes_json,
        connected_by_user_id
      )
      VALUES (?, ?, 'twitch', ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (workspace_id, provider, provider_user_id)
      DO UPDATE SET
        provider_username = excluded.provider_username,
        access_token_ciphertext = excluded.access_token_ciphertext,
        refresh_token_ciphertext = excluded.refresh_token_ciphertext,
        token_expires_at = excluded.token_expires_at,
        scopes_json = excluded.scopes_json,
        connected_by_user_id = excluded.connected_by_user_id,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    `)
      .bind(
        connectedAccountId,
        storedState.workspace_id,
        twitchUser.id,
        twitchUser.login,
        accessTokenCiphertext,
        refreshTokenCiphertext,
        tokenExpiresAt,
        JSON.stringify(validated.scopes ?? []),
        storedState.user_id,
      )
      .run();

    return redirectResponse(
      frontendRedirect(env, "connected"),
    );
  } catch (error) {
    console.error(
      "Twitch OAuth callback failed:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return redirectResponse(
      frontendRedirect(env, "connection_failed"),
    );
  }
}

async function getTwitchConnectionStatus(
  request: Request,
  env: Env,
): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);

  if (!user) {
    return errorResponse(
      "UNAUTHORIZED",
      "Sign in to view connected accounts.",
      401,
      crypto.randomUUID(),
    );
  }

  const workspaceId = await getWorkspaceForRequest(request, user.id, env);

  if (!workspaceId) {
    return errorResponse(
      "WORKSPACE_NOT_FOUND",
      "Your personal workspace could not be found.",
      404,
      crypto.randomUUID(),
    );
  }

  const account = await env.DB.prepare(`
    SELECT
      id,
      provider_user_id,
      provider_username,
      token_expires_at,
      scopes_json,
      created_at,
      updated_at
    FROM connected_accounts
    WHERE workspace_id = ?
      AND provider = 'twitch'
    ORDER BY updated_at DESC
    LIMIT 1
  `)
    .bind(workspaceId)
    .first<{
      id: string;
      provider_user_id: string;
      provider_username: string;
      token_expires_at: string | null;
      scopes_json: string;
      created_at: string;
      updated_at: string;
    }>();

  if (!account) {
    return jsonResponse(
      {
        data: {
          connected: false,
          account: null,
        },
      },
      200,
      crypto.randomUUID(),
    );
  }

  return jsonResponse(
    {
      data: {
        connected: true,
        account: {
          id: account.id,
          twitchUserId: account.provider_user_id,
          username: account.provider_username,
          tokenExpiresAt: account.token_expires_at,
          scopes: JSON.parse(account.scopes_json),
          connectedAt: account.created_at,
          updatedAt: account.updated_at,
        },
      },
    },
    200,
    crypto.randomUUID(),
  );
}

async function disconnectTwitch(
  request: Request,
  env: Env,
): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);

  if (!user) {
    return errorResponse(
      "UNAUTHORIZED",
      "Sign in to disconnect Twitch.",
      401,
      crypto.randomUUID(),
    );
  }

  const workspaceId = await getWorkspaceForRequest(request, user.id, env);

  if (!workspaceId) {
    return errorResponse(
      "WORKSPACE_NOT_FOUND",
      "Your personal workspace could not be found.",
      404,
      crypto.randomUUID(),
    );
  }

  const account = await env.DB.prepare(`
    SELECT id, access_token_ciphertext
    FROM connected_accounts
    WHERE workspace_id = ?
      AND provider = 'twitch'
    LIMIT 1
  `)
    .bind(workspaceId)
    .first<{
      id: string;
      access_token_ciphertext: string;
    }>();

  if (!account) {
    return jsonResponse(
      {
        data: {
          disconnected: true,
          alreadyDisconnected: true,
        },
      },
      200,
      crypto.randomUUID(),
    );
  }

  try {
    const accessToken = await decryptToken(
      account.access_token_ciphertext,
      env.TWITCH_TOKEN_ENCRYPTION_KEY,
    );

    const revokeResponse = await fetch(
      "https://id.twitch.tv/oauth2/revoke",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: env.TWITCH_CLIENT_ID,
          token: accessToken,
        }),
      },
    );

    if (!revokeResponse.ok) {
      throw new Error("Twitch token revocation failed.");
    }
  } catch (error) {
    console.error(
      "Twitch token revocation failed:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return errorResponse(
      "TWITCH_REVOCATION_FAILED",
      "Twitch could not revoke the token. The connection was not removed.",
      502,
      crypto.randomUUID(),
    );
  }

  await env.DB.prepare(`
    DELETE FROM connected_accounts
    WHERE id = ?
      AND workspace_id = ?
  `)
    .bind(account.id, workspaceId)
    .run();

  return jsonResponse(
    {
      data: {
        disconnected: true,
      },
    },
    200,
    crypto.randomUUID(),
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestId = crypto.randomUUID();
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") ?? undefined;
    const origins = allowedOrigins(env);

    if (origin && !origins.has(origin)) {
      return errorResponse(
        "ORIGIN_NOT_ALLOWED",
        "This origin is not allowed to access the STREAMLINE API.",
        403,
        requestId,
      );
    }

    const responseOrigin =
      origin && origins.has(origin) ? origin : undefined;

    if (request.method === "OPTIONS") {
      const headers = new Headers({
        "Access-Control-Allow-Methods":
          "GET, POST, PUT, PATCH, DELETE, OPTIONS",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin",
      });

      const requestedHeaders =
        request.headers.get("Access-Control-Request-Headers");

      headers.set(
        "Access-Control-Allow-Headers",
        requestedHeaders ||
          "Content-Type, Authorization, X-Request-Id",
      );

      if (responseOrigin) {
        addCorsHeaders(headers, responseOrigin);
      }

      return new Response(null, {
        status: 204,
        headers,
      });
    }

    if (url.pathname === MIGRATION_PREVIEW_PATH) {
      const isLocal =
        url.hostname === "127.0.0.1" ||
        url.hostname === "localhost";

      if (!isLocal) {
        return errorResponse(
          "NOT_FOUND",
          "The requested route does not exist.",
          404,
          requestId,
          responseOrigin,
        );
      }

      if (request.method !== "POST") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Only POST is supported for this endpoint.",
          405,
          requestId,
          responseOrigin,
        );
      }

      const authorization =
        request.headers.get("Authorization");

      const expectedAuthorization =
        `Bearer ${env.MIGRATION_SECRET}`;

      if (
        !env.MIGRATION_SECRET ||
        authorization !== expectedAuthorization
      ) {
        return errorResponse(
          "UNAUTHORIZED",
          "A valid migration secret is required.",
          401,
          requestId,
          responseOrigin,
        );
      }

      try {
        const migrations = await getMigrations(
          createAuthOptions(env),
          { throwOnUnsafe: false },
        );

        const sql = await migrations.compileMigrations();

        return jsonResponse(
          {
            data: {
              previewOnly: true,
              changes: {
                tablesToCreate: migrations.toBeCreated,
                fieldsToAdd: migrations.toBeAdded,
                indexesToAdd: migrations.toBeAddedIndexes,
                unsafeChanges: migrations.unsafeChanges,
                schemaProblems: migrations.schemaProblems,
              },
              sql,
            },
          },
          200,
          requestId,
          responseOrigin,
        );
      } catch {
        return errorResponse(
          "MIGRATION_PREVIEW_FAILED",
          "Could not generate the migration preview.",
          500,
          requestId,
          responseOrigin,
        );
      }
    }

    if (
      url.pathname === AUTH_PREFIX ||
      url.pathname.startsWith(`${AUTH_PREFIX}/`)
    ) {
      const auth = createAuth(env);
      const response = await auth.handler(request);

      if (responseOrigin) {
        const headers = new Headers(response.headers);
        addCorsHeaders(headers, responseOrigin);

        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      }

      return response;
    }

    if (url.pathname === WORKSPACES_PATH) {
      if (request.method !== "GET" && request.method !== "POST") {
        return errorResponse("METHOD_NOT_ALLOWED", "Only GET and POST are supported for this endpoint.", 405, requestId, responseOrigin);
      }
      try {
        const response = request.method === "GET"
          ? await listWorkspaces(request, env)
          : await createWorkspace(request, env);
        if (responseOrigin) {
          const headers = new Headers(response.headers);
          addCorsHeaders(headers, responseOrigin);
          headers.set("Access-Control-Allow-Headers", "Content-Type, X-Workspace-Id, Accept");
          return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
        }
        return response;
      } catch (error) {
        console.error("Workspace route failed:", error instanceof Error ? error.message : "Unknown error");
        return errorResponse("WORKSPACE_REQUEST_FAILED", "Could not process the workspace request.", 500, requestId, responseOrigin);
      }
    }

    if (url.pathname === TWITCH_CONNECT_PATH) {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Only GET is supported for this endpoint.",
          405,
          requestId,
          responseOrigin,
        );
      }

      try {
        const response = await startTwitchConnection(request, env);

        if (responseOrigin) {
          const headers = new Headers(response.headers);
          addCorsHeaders(headers, responseOrigin);

          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }

        return response;
      } catch (error) {
        console.error(
          "Could not start Twitch connection:",
          error instanceof Error ? error.message : "Unknown error",
        );

        return errorResponse(
          "TWITCH_CONNECT_FAILED",
          "Could not start the Twitch connection.",
          500,
          requestId,
          responseOrigin,
        );
      }
    }

    if (url.pathname === TWITCH_LIVE_PATH) {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Only GET is supported for this endpoint.",
          405,
          requestId,
          responseOrigin,
        );
      }

      try {
        const response = await getTwitchLiveAnalytics(request, env);

        if (responseOrigin) {
          const headers = new Headers(response.headers);
          addCorsHeaders(headers, responseOrigin);
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }

        return response;
      } catch (error) {
        console.error(
          "Twitch live analytics route failed:",
          error instanceof Error ? error.message : "Unknown error",
        );
        return errorResponse(
          "TWITCH_LIVE_ANALYTICS_FAILED",
          "Could not retrieve Twitch live analytics.",
          500,
          requestId,
          responseOrigin,
        );
      }
    }

    if (url.pathname === REMOTE_SOCKET_PATH) {
      return openRelaySocket(request, env, requestId);
    }

    if (url.pathname === PRODUCER_PATH) {
      if (request.method !== "POST") {
        return errorResponse("METHOD_NOT_ALLOWED", "Only POST is supported for this endpoint.", 405, requestId, responseOrigin);
      }

      try {
        const response = await writeStreamPackage(request, env);
        if (!responseOrigin) return response;
        const headers = new Headers(response.headers);
        addCorsHeaders(headers, responseOrigin);
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      } catch (error) {
        console.error("Producer route failed:", error instanceof Error ? error.message : "Unknown error");
        return errorResponse("PRODUCER_FAILED", "The AI writer could not answer.", 500, requestId, responseOrigin);
      }
    }

    if (url.pathname === REMOTE_TICKET_PATH) {
      if (request.method !== "POST") {
        return errorResponse("METHOD_NOT_ALLOWED", "Only POST is supported for this endpoint.", 405, requestId, responseOrigin);
      }

      try {
        const response = await issueRelayTicket(request, env);
        if (!responseOrigin) return response;
        const headers = new Headers(response.headers);
        addCorsHeaders(headers, responseOrigin);
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      } catch (error) {
        console.error("Relay ticket failed:", error instanceof Error ? error.message : "Unknown error");
        return errorResponse("REMOTE_FAILED", "Could not prepare the connection.", 500, requestId, responseOrigin);
      }
    }

    if (url.pathname === TWITCH_CHANNEL_PATH) {
      if (request.method !== "PATCH") {
        return errorResponse("METHOD_NOT_ALLOWED", "Only PATCH is supported for this endpoint.", 405, requestId, responseOrigin);
      }

      try {
        const response = await updateTwitchChannel(request, env);
        if (!responseOrigin) return response;
        const headers = new Headers(response.headers);
        addCorsHeaders(headers, responseOrigin);
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      } catch (error) {
        console.error("Twitch channel route failed:", error instanceof Error ? error.message : "Unknown error");
        return errorResponse("TWITCH_UPDATE_FAILED", "Could not reach Twitch. Check the connection in Settings.", 502, requestId, responseOrigin);
      }
    }

    if (url.pathname === TWITCH_CALLBACK_PATH) {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Only GET is supported for this endpoint.",
          405,
          requestId,
          responseOrigin,
        );
      }

      return handleTwitchCallback(request, env);
    }

    if (url.pathname === TWITCH_STATUS_PATH) {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Only GET is supported for this endpoint.",
          405,
          requestId,
          responseOrigin,
        );
      }

      try {
        const response = await getTwitchConnectionStatus(
          request,
          env,
        );

        if (responseOrigin) {
          const headers = new Headers(response.headers);
          addCorsHeaders(headers, responseOrigin);

          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }

        return response;
      } catch (error) {
        console.error(
          "Could not retrieve Twitch status:",
          error instanceof Error ? error.message : "Unknown error",
        );

        return errorResponse(
          "TWITCH_STATUS_FAILED",
          "Could not retrieve Twitch connection status.",
          500,
          requestId,
          responseOrigin,
        );
      }
    }

    if (url.pathname === TWITCH_DISCONNECT_PATH) {
      if (request.method !== "POST") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Only POST is supported for this endpoint.",
          405,
          requestId,
          responseOrigin,
        );
      }

      try {
        const response = await disconnectTwitch(request, env);

        if (responseOrigin) {
          const headers = new Headers(response.headers);
          addCorsHeaders(headers, responseOrigin);

          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }

        return response;
      } catch (error) {
        console.error(
          "Could not disconnect Twitch:",
          error instanceof Error ? error.message : "Unknown error",
        );

        return errorResponse(
          "TWITCH_DISCONNECT_FAILED",
          "Could not disconnect the Twitch account.",
          500,
          requestId,
          responseOrigin,
        );
      }
    }

    if (url.pathname === `${API_PREFIX}/health`) {
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Only GET is supported for this endpoint.",
          405,
          requestId,
          responseOrigin,
        );
      }

      try {
        await env.DB.prepare("SELECT 1").first();

        return jsonResponse(
          {
            data: {
              status: "ok",
              service: "streamline-api",
              apiVersion: "v1",
              database: "connected",
            },
          },
          200,
          requestId,
          responseOrigin,
        );
      } catch {
        return errorResponse(
          "DATABASE_UNAVAILABLE",
          "The database is currently unavailable.",
          503,
          requestId,
          responseOrigin,
        );
      }
    }

    return errorResponse(
      "NOT_FOUND",
      "The requested API route does not exist.",
      404,
      requestId,
      responseOrigin,
    );
  },
};
