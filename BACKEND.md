# STREAMLINE backend

This document describes the backend that is present in version 0.6.0. The API runs as a Cloudflare Worker, separately from the React frontend.

## Architecture

- Runtime: Cloudflare Workers.
- Language: TypeScript.
- Entry point: `worker/index.ts`.
- API prefix: `/api/v1`.
- Authentication: Better Auth, mounted at `/api/auth`.
- Database: Cloudflare D1, bound as `DB`.
- AI: Cloudflare Workers AI, bound as `AI`.
- Remote device relay: Cloudflare Durable Objects, bound as `RELAY`.
- Deployment configuration: `wrangler.jsonc`.

The frontend is a static Vite application deployed to Cloudflare Pages. The Worker is deployed separately. Browser-to-OBS WebSocket traffic is direct for the host computer; the Worker does not proxy ordinary local OBS commands.

## Cloudflare bindings

The current `wrangler.jsonc` declares these bindings:

| Binding | Resource | Use |
|---|---|---|
| `DB` | D1 database `streamline-db` | Account, workspace, provider connection, OAuth state, and Better Auth data. |
| `AI` | Workers AI | Stream package generation. |
| `RELAY` | Durable Object namespace using `ObsRelay` | Remote OBS message relay and per-account daily AI write counter. |

The Durable Object class is exported from `worker/relay.ts` and re-exported by `worker/index.ts`. The Wrangler Durable Object migration is tagged `v1`.

The D1 binding includes the database ID and `migrations/` directory in the checked-in Wrangler configuration. Do not replace it with a placeholder.

## Authentication and profiles

Better Auth is configured in `worker/auth.ts`.

Current authentication behavior:

- Email/password sign-up and sign-in.
- Session lookup and sign-out.
- Optional Google sign-in when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are configured.
- HTTP-only, secure cookies with `SameSite=None`.
- Personal workspace creation after user creation and an ensure-workspace hook on email sign-in.
- User profile updates through Better Auth.

The Better Auth user model maps its `name` field to `users.display_name` and `image` to `users.avatar_url`. The Settings form labels the name field **Username**. The Worker validates it as 2 to 40 characters after trimming and whitespace normalization. It is a profile name stored on the user record, not a separate unique handle.

Profile pictures are cropped and resized in the browser by `src/lib/avatar.ts` to a centred 256 by 256 pixel square. The browser creates a JPEG data URL and limits its encoded length before upload. The auth hook accepts supported image data URLs within its server-side size limit, or a short HTTPS image URL.

Email verification delivery is not configured for production, and the current Better Auth configuration does not require email verification.

## Workspace authorization

The Worker resolves the active workspace from the `X-Workspace-Id` header or the `workspaceId` query parameter. If neither is provided, it uses the deterministic personal workspace ID for the authenticated user.

Before workspace-scoped data is accessed, the Worker checks `workspace_members` for a membership row matching both the workspace and user. Do not trust a workspace or user ID supplied by the browser without a server-side membership check.

The workspace endpoints accept:

- `GET /api/v1/workspaces`: list the authenticated user's workspaces.
- `POST /api/v1/workspaces`: create a workspace. Names must be 2 to 48 characters.

## API routes

Routes implemented in `worker/index.ts`:

| Method | Path | Authentication / purpose |
|---|---|---|
| GET | `/api/v1/health` | Health check; checks D1 connectivity. |
| GET | `/api/v1/workspaces` | Authenticated workspace list. |
| POST | `/api/v1/workspaces` | Authenticated workspace creation. |
| GET | `/api/v1/integrations/twitch/connect` | Starts OAuth for an authenticated user and active workspace. |
| GET | `/api/v1/integrations/twitch/callback` | Twitch OAuth callback. |
| GET | `/api/v1/integrations/twitch/status` | Workspace Twitch connection status. |
| GET | `/api/v1/integrations/twitch/live` | Current Twitch channel and stream information. |
| PATCH | `/api/v1/integrations/twitch/channel` | Updates Twitch title, category, and tags. |
| POST | `/api/v1/integrations/twitch/disconnect` | Disconnects/revokes Twitch. |
| POST | `/api/v1/producer/write` | Workers AI stream package endpoint. |
| POST | `/api/v1/remote/ticket` | Creates a signed relay ticket. |
| GET (WebSocket upgrade) | `/api/v1/remote/socket` | Joins the remote-control relay. |
| Various | `/api/auth/*` | Better Auth endpoints, including profile updates. |

The Worker also contains a local/development migration preview route at `/__dev/migration-preview`. It is not part of the public application API.

Responses include request metadata. CORS is based on exact origins from `ALLOWED_ORIGINS` and supports credentialed requests. Unsupported methods return a structured `405`, and unknown paths return a structured `404`.

## AI stream producer

The producer implementation is in `worker/producer.ts`; the route and authorization/quota handling are in `worker/index.ts`.

The endpoint is `POST /api/v1/producer/write`. It accepts a game/category, vibe, notes, and a list of titles to avoid. The Worker requires an authenticated user and consumes one daily write from that user's relay Durable Object. The limit is 40 writes per account per UTC day.

Models are attempted in this order:

1. `@cf/openai/gpt-oss-120b`
2. `@cf/meta/llama-3.3-70b-instruct-fp8-fast`

The Worker validates and normalizes model output before returning titles, a description, and tags. If a model fails or returns unusable output, the route returns an AI-unavailable error. The frontend then uses ready-made lines from `src/lib/plan.ts`. Guests do not call this endpoint, and the frontend also uses ready-made lines when a user has exceeded the quota. The frontend displays a notice when it falls back.

The quota is stored in Durable Object storage, not in a D1 usage table. The relay Durable Object also coordinates connected host and remote devices for that account.

## Twitch integration

Twitch OAuth is implemented in `worker/index.ts`.

1. An authenticated user requests the connect endpoint.
2. The Worker resolves and verifies workspace membership.
3. The Worker creates a random state value, stores its SHA-256 hash with the user, workspace, redirect URI, and expiry, and returns a Twitch authorization URL.
4. Twitch returns the authorization code and state to the callback.
5. The Worker validates and consumes the state, exchanges the code, validates the access token, and retrieves the Twitch profile.
6. Access and refresh tokens are encrypted before being stored in D1.

OAuth state expires after 10 minutes. Twitch channel updates require the `channel:manage:broadcast` scope. The frontend sends the title, category, and tags only when the user explicitly activates **Update Twitch**.

Token encryption uses AES-GCM through the Web Crypto API. The encryption key is supplied as the Worker secret `TWITCH_TOKEN_ENCRYPTION_KEY`, represented by 64 hexadecimal characters. Tokens are stored as ciphertext in D1 and are not returned to the frontend.

The Worker refreshes an expired or nearly expired access token when a refresh token is available. Disconnect/revocation is also implemented.

## Remote OBS relay

The relay is implemented in `worker/relay.ts` as the Durable Object class `ObsRelay`.

- Each account's signed ticket identifies that account and the role, host or remote.
- Tickets are signed with HMAC and expire after 60 seconds.
- The Worker validates the ticket before routing a WebSocket connection to the account's Durable Object.
- The relay forwards supported request, response, event, and status messages between the host and remote clients.
- Relay messages are not stored.
- The computer connected to OBS must remain open and connected to act as the host.

The frontend restricts the OBS requests that can be forwarded. The relay is not a general-purpose tunnel and does not expose the host computer's filesystem or OBS settings.

## Local development

From the repository root:

```bash
npm install
npm run dev:api
```

Wrangler normally serves the API at `http://localhost:8787`.

Check the health route:

```bash
curl http://localhost:8787/api/v1/health
```

The local Worker allows the Vite origin `http://localhost:5173` by default when no explicit origin list is configured. Run the frontend separately with `npm run dev`. Set `VITE_API_URL=http://localhost:8787` when local frontend requests should use the local Worker.

Type-check the Worker with:

```bash
npm run check:api
```

## D1 migrations

The schema files are in `migrations/`:

- `0001_initial.sql`: application tables for users, workspaces, membership, connected accounts, OAuth states, stream sessions, stream metrics, and workspace settings.
- `0002_better_auth.sql`: Better Auth tables and schema additions.

Apply migrations from the repository root. Use the local database first:

```bash
npx wrangler d1 migrations apply streamline-db --local
```

After confirming the target Cloudflare account and database, apply to production:

```bash
npx wrangler d1 migrations apply streamline-db --remote
```

Do not create a replacement D1 database or edit its binding as part of routine setup. The current database binding is already present in `wrangler.jsonc`.

## Configuration

### Worker variables

| Variable | Purpose |
|---|---|
| `ALLOWED_ORIGINS` | Comma-separated exact browser origins allowed by CORS and Better Auth. |
| `BETTER_AUTH_URL` | Canonical Worker auth URL. |
| `TWITCH_REDIRECT_URI` | Exact OAuth callback URL registered with Twitch. |

### Worker secrets

Configure these in Cloudflare as Worker secrets. Do not commit values:

- `BETTER_AUTH_SECRET`
- `MIGRATION_SECRET`
- `TWITCH_CLIENT_ID`
- `TWITCH_CLIENT_SECRET`
- `TWITCH_TOKEN_ENCRYPTION_KEY`
- `GOOGLE_CLIENT_ID` (optional)
- `GOOGLE_CLIENT_SECRET` (optional)

Both Google credentials are required to enable Google sign-in. The Twitch client credentials and token encryption key are required for Twitch integration.

### Frontend variable

`VITE_API_URL` is the frontend's Worker API base URL. It is public browser configuration, not a place for secrets.

## Deployment

The frontend and Worker are independent deployments.

### Frontend: Cloudflare Pages

The Pages project builds with:

```bash
npm run build
```

The build output is `dist/`. The Cloudflare Pages project is connected to the repository's production branch. Pushing to `main` triggers the frontend deployment automatically.

### Worker: Cloudflare Workers

Changes to `worker/` or `wrangler.jsonc` require a Worker deployment from the developer's computer. From the repository root, run:

```bash
npm run deploy:api
```

Wrangler must be authenticated to the correct Cloudflare account. Pushing Worker changes to GitHub does not deploy the Worker automatically. Likewise, deploying the Worker does not rebuild the Pages frontend.

Production API URL:

`https://streamline-api.shahzilakhtar777.workers.dev`

Production Twitch callback:

`https://streamline-api.shahzilakhtar777.workers.dev/api/v1/integrations/twitch/callback`

Register the exact callback URL in the Twitch Developer Console and keep `ALLOWED_ORIGINS` aligned with the frontend origin.

## Data model

The D1 schema is managed through SQL migrations in `migrations/`. It includes users, workspaces, workspace members, connected accounts, OAuth state, stream sessions, stream metrics, workspace settings, and Better Auth tables.

The presence of stream session and metric tables is not evidence of a complete historical analytics pipeline. The AI daily quota is stored by the relay Durable Object, not in D1.

## Security notes

- Never expose OBS WebSocket publicly.
- Keep OBS authentication enabled. The OBS password stays in the browser.
- Never put secrets in frontend variables, source control, or documentation.
- Twitch tokens are encrypted before D1 storage.
- OAuth state is random, hashed, short-lived, and single-use.
- Verify workspace membership on the server for workspace-scoped operations.
- Use exact CORS origins, not wildcard origins.
- Remote control depends on the OBS host browser remaining connected.
- Production email verification delivery is not configured.
- Browser cookie policy can affect sessions because the frontend and Worker use different sites.
