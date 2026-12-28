# STREAMLINE

**Creator Operations Command Centre**

STREAMLINE is a browser-based creator operations dashboard for managing an OBS production setup and a Twitch channel. It includes direct OBS controls, account and workspace management, Twitch connectivity, an AI stream producer, live channel information, and a remote control relay for a user's own devices.

The frontend and API are deployed separately.

- **Production frontend:** https://streamline-9lo.pages.dev
- **API Worker:** https://streamline-api.shahzilakhtar777.workers.dev
- **Repository:** https://github.com/shazshu/streamline
- **Version:** 0.6.0

## Purpose and vision

Streaming is more than going live. Creators prepare scenes and sources, check audio and output state, manage their channel, monitor a broadcast, and review performance. These activities are commonly split between OBS, a streaming platform dashboard, browser tabs, and utility tools.

STREAMLINE aims to provide one place to manage that workflow:

1. **Prepare:** configure the production environment and prepare stream metadata.
2. **Connect:** link the local OBS instance and the creator's Twitch account.
3. **Operate:** monitor broadcast state and issue production commands.
4. **Understand:** bring channel and production signals into one analytics surface.
5. **Scale:** support multiple creator workspaces and, eventually, durable stream history and richer team workflows.

Version 0.6.0 implements direct OBS control, remote control through the private device relay, Twitch connectivity and channel updates, live production views, workspaces, and the AI Stream Producer. The longer-term direction, including durable stream history and richer team workflows, remains a roadmap rather than shipped functionality.


## The second-screen problem

A streamer should not have to keep moving away from a game to check OBS, change a scene, adjust audio, or manage the broadcast. On a single-monitor setup, switching between a game and OBS can interrupt play and contribute to performance issues on some systems. Even with two monitors, keeping OBS visible and interacting with it can be distracting.

STREAMLINE is being built around a different workflow: keep the game on the main display and use a phone, tablet, or another computer as a companion control surface. The creator can check stream readiness, see production status, and trigger supported OBS actions from that separate device. This gives creators without a second monitor another way to access their production controls.

Remote control is implemented through a private relay between devices signed in to the same account. The computer connected to OBS must keep STREAMLINE open, remain connected to OBS, and have device sharing enabled in Settings. The relay forwards supported commands; it is not a hardware control surface or a general-purpose tunnel. See [Remote control from another device](#remote-control-from-another-device).


## Contents

- [Purpose and vision](#purpose-and-vision)
- [The second-screen problem](#the-second-screen-problem)
- [Features](#features)
- [Architecture](#architecture)
- [Technology](#technology)
- [OBS](#obs)
- [Twitch](#twitch)
- [Accounts and profiles](#accounts-and-profiles)
- [API routes](#api-routes)
- [Cloudflare configuration](#cloudflare-configuration)
- [Local development](#local-development)
- [Deployment](#deployment)
- [Data and migrations](#data-and-migrations)
- [Security and limitations](#security-and-limitations)
- [Repository structure](#repository-structure)

## Features

### OBS production controls

When connected to OBS over obs-websocket-js v5, STREAMLINE can read the current scene and output state, switch scenes, inspect scene sources, change source visibility and lock state, manage audio mute and volume, start and stop streaming and recording, and save a replay when the replay buffer is available.

The browser connects to OBS directly. These OBS commands do not pass through the Cloudflare API Worker.

### Remote control from another device

A signed-in user can use a phone, tablet, or another computer to control OBS through a private relay. The computer running OBS stays open in STREAMLINE and maintains the local OBS connection. It joins the account's Durable Object relay as the host. Other signed-in devices join as remotes.

A remote device requests a short-lived ticket from `POST /api/v1/remote/ticket` and then opens `GET /api/v1/remote/socket` as a WebSocket. Tickets expire after one minute. The relay forwards a fixed set of supported OBS commands and events; it does not store messages. The OBS computer must remain connected and sharing must be enabled in Settings.

This is software-based remote control. There is no Elgato device or hardware SDK integration, and there is no complete macro system.

### AI Stream Producer

The AI Stream Producer is available to signed-in users. It sends a game or category, one of nine vibes, notes, and recently used titles to the Worker at `POST /api/v1/producer/write`. Cloudflare Workers AI attempts these models in order:

1. `@cf/openai/gpt-oss-120b`
2. `@cf/meta/llama-3.3-70b-instruct-fp8-fast`

A successful response can provide up to five title choices, a description, and tags. The selected title can be edited before it is used. The account limit is 40 AI writes per UTC day. The limit is tracked by the account's relay Durable Object.

Guests do not call the AI endpoint. Guests, requests that fail, and requests over the daily limit use ready-made lines from `src/lib/plan.ts`. Signed-in users are shown a notice when ready-made lines are used. The producer does not publish anything to Twitch by itself.

### Twitch channel update

The producer's **Update Twitch** action sends the selected title, category, and tags to Twitch only after the user presses the button. There is no automatic channel update when a package is generated or edited. The Worker requires the `channel:manage:broadcast` Twitch permission.

### User profile

Signed-in users can change the profile name shown as **Username** in Settings and add or remove a profile picture. The name is checked by the Worker and must contain 2 to 40 characters. The browser crops the selected picture to a centred 256 by 256 pixel square and compresses it before sending it to Better Auth. The profile data is stored with the user record.

The code stores this value as the Better Auth user name, mapped to the database's `display_name` field. It is a profile name, not a separate unique public handle.

### Hideable navigation

On screens wider than 900 pixels, the top bar can hide or show the left navigation. The choice is stored in browser local storage under `streamline-nav`. The Stream Deck layout becomes more compact while the navigation is hidden. On smaller screens, the mobile navigation is used instead.

### Animated cat

The cat in the interface can walk, sit, blink, follow the pointer with its eyes, sleep after being left alone, and jump when clicked. It stops moving when the operating system's reduced-motion preference is enabled. Its animation also pauses when it is not visible or the browser tab is hidden.

### Overview and Analytics

Overview reflects the current browser's OBS connection and live production state. Analytics displays current information available from Twitch and OBS. Twitch live data refreshes while the Analytics page is active and the account is signed in and connected.

These are live/current views. The presence of stream session and metric tables does not mean a complete historical analytics pipeline is implemented.

### Workspaces and guest use

Guests can use local parts of the interface. Guest preferences are stored in the browser. Signed-in users receive a personal workspace and can create and select additional workspaces. Workspace-scoped API operations check membership on the Worker.

## Architecture

STREAMLINE has a static frontend and a separately deployed API Worker.

```text
Browser
  |
  +-- Cloudflare Pages: React + Vite frontend
  |     |
  |     +-- OBS WebSocket (direct connection from the browser)
  |     |
  |     +-- HTTPS requests
  |             |
  |        Cloudflare Worker
  |          |-- Better Auth
  |          |-- D1 database (DB)
  |          |-- Workers AI (AI)
  |          |-- Durable Object namespace (RELAY)
  |          +-- Twitch OAuth and Twitch Helix API
  |
  +-- Remote browser devices connect to the account relay
```

### Frontend

The React 18 and TypeScript application is built with Vite 6 and hosted on Cloudflare Pages. The frontend API base URL is configured with `VITE_API_URL`. The API helper contains a development fallback to `http://localhost:8787`; published builds use the configured production Worker URL.

### API Worker

The Worker entry point is `worker/index.ts`. It handles Better Auth, workspace operations, profile validation through Better Auth hooks, Twitch OAuth and channel operations, AI stream copy generation, remote relay tickets and WebSocket connections, CORS, and health checks.

### Cloudflare bindings

The current `wrangler.jsonc` configures three bindings:

| Binding | Cloudflare service | Purpose |
|---|---|---|
| `DB` | D1 | Users, workspaces, membership, connected accounts, OAuth state, settings, and Better Auth data. |
| `AI` | Workers AI | Generate stream titles, descriptions, and tags. |
| `RELAY` | Durable Objects | Per-account remote OBS relay and daily AI write counter. |

The Durable Object class is `ObsRelay`, implemented in `worker/relay.ts`. Wrangler's migration tag is `v1`.

## Technology

| Area | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite 6 |
| UI icons | lucide-react |
| OBS | obs-websocket-js v5 |
| API runtime | Cloudflare Workers |
| Worker tooling | Wrangler 4 |
| Database | Cloudflare D1 |
| Durable coordination | Cloudflare Durable Objects |
| AI | Cloudflare Workers AI |
| Authentication | Better Auth |
| Streaming platform | Twitch OAuth 2.0 and Twitch Helix |
| Hosting | Cloudflare Pages |
| Token encryption | Web Crypto API, AES-GCM |

Dependency versions and npm scripts are defined in `package.json`.

## OBS

### Connect OBS

1. Open OBS Studio.
2. Open **Tools → WebSocket Server Settings**.
3. Enable the WebSocket server and confirm its port. OBS commonly uses port 4455.
4. Keep authentication enabled and set a password.
5. In STREAMLINE, enter the OBS WebSocket address and password, then connect.

The default local address is `ws://127.0.0.1:4455`. The OBS password is held in frontend memory for the active connection and is not sent to the Worker or saved in local storage.

Do not expose the OBS WebSocket port directly to the public internet. A hosted HTTPS page may not be able to connect directly to a LAN `ws://` address because of browser security restrictions. Use the remote relay for other devices.

### Remote control

Keep STREAMLINE open on the computer connected to OBS. Sign in on each device with the same account. Enable **Control from other devices** in Settings on the OBS computer. If that browser tab closes, sleeps, or loses its OBS connection, remote controls stop working until it reconnects.

## Twitch

Twitch is connected through the Worker. The browser does not receive the Twitch client secret.

The Worker creates and stores a hashed, short-lived OAuth state, redirects the user to Twitch, handles the callback, validates the token, retrieves the channel profile, and encrypts access and refresh tokens before storing them in D1. OAuth state expires after 10 minutes.

The channel update endpoint needs the `channel:manage:broadcast` permission. If an existing Twitch connection does not have that permission, reconnect and approve the updated permission request.

The current integration covers account connection, status, current live channel information, channel title/category/tag updates, and disconnect. It does not implement Twitch chat, moderation, follower/subscriber reporting, or historical Twitch analytics.

## Accounts and profiles

Better Auth is configured in `worker/auth.ts` and served under `/api/auth`.

The current account features include:

- Email and password sign-up and sign-in.
- Session lookup and sign-out.
- Optional Google sign-in when both Google OAuth credentials are configured.
- Personal workspace creation when an account is created, and a check for existing accounts on email sign-in.
- Workspace listing, creation, and membership checks.
- Profile name and picture updates.

The Better Auth user model maps `name` to `users.display_name` and `image` to `users.avatar_url`. Profile names are checked as 2 to 40 characters. Profile images must be an accepted image data URL or HTTPS URL and are size-limited by the Worker.

Email verification delivery is not configured for production. The current auth configuration does not require email verification.

## API routes

The routes below are implemented in `worker/index.ts`. Better Auth also handles its own routes under `/api/auth/*`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Health check, including a D1 connectivity check. |
| GET | `/api/v1/workspaces` | List the signed-in user's workspaces. |
| POST | `/api/v1/workspaces` | Create a workspace. |
| GET | `/api/v1/integrations/twitch/connect` | Start Twitch OAuth. |
| GET | `/api/v1/integrations/twitch/callback` | Handle the Twitch OAuth callback. |
| GET | `/api/v1/integrations/twitch/status` | Read Twitch connection status for the active workspace. |
| GET | `/api/v1/integrations/twitch/live` | Read current Twitch channel and stream information. |
| PATCH | `/api/v1/integrations/twitch/channel` | Update the Twitch title, category, and tags. |
| POST | `/api/v1/integrations/twitch/disconnect` | Disconnect and revoke the Twitch connection. |
| POST | `/api/v1/producer/write` | Generate a stream package with Workers AI. |
| POST | `/api/v1/remote/ticket` | Issue a short-lived signed relay ticket. |
| GET (WebSocket upgrade) | `/api/v1/remote/socket` | Join the account's remote-control relay. |
| Various | `/api/auth/*` | Better Auth sign-up, sign-in, session, profile, and sign-out operations. |

Workspace-scoped integration requests use the `X-Workspace-Id` header. The Worker checks that the signed-in user belongs to the requested workspace. CORS uses exact origins from `ALLOWED_ORIGINS` and credentialed requests.

## Cloudflare configuration

The Worker configuration is in `wrangler.jsonc`. It declares `DB`, `AI`, and `RELAY`. The D1 database is named `streamline-db`; the current configuration includes its database ID and migrations directory.

### Worker variables

| Variable | Purpose |
|---|---|
| `ALLOWED_ORIGINS` | Comma-separated list of exact allowed frontend origins. |
| `TWITCH_REDIRECT_URI` | Exact Twitch OAuth callback URL. |
| `BETTER_AUTH_URL` | Canonical Worker auth URL. |

### Worker secrets

Set these as Cloudflare Worker secrets. Do not put their values in documentation, source control, or frontend variables.

| Secret | Purpose |
|---|---|
| `BETTER_AUTH_SECRET` | Better Auth secret. |
| `MIGRATION_SECRET` | Protects the migration-preview route. |
| `TWITCH_CLIENT_ID` | Twitch application client ID. |
| `TWITCH_CLIENT_SECRET` | Twitch application client secret. |
| `TWITCH_TOKEN_ENCRYPTION_KEY` | 32-byte AES-GCM key encoded as 64 hexadecimal characters. |
| `GOOGLE_CLIENT_ID` | Optional Google OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | Optional Google OAuth client secret. |

Google sign-in is registered only when both Google credentials are configured. The Worker expects the required Twitch and Better Auth settings to be present in its environment.

### Frontend variable

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Worker API base URL used by the frontend. |

Vite exposes `VITE_*` variables to browser code. Never place secrets in them.

## Local development

### Requirements

- Node.js 20 or newer.
- npm.
- A Cloudflare account and Wrangler authentication for Worker and D1 operations.
- OBS Studio with its WebSocket server enabled for OBS testing.
- Twitch Developer application credentials for Twitch OAuth testing.

### Install dependencies

Run from the repository root:

```bash
npm install
```

### Start the frontend

```bash
npm run dev
```

Vite normally serves the frontend at `http://localhost:5173`.

### Start the Worker

Open a second terminal:

```bash
npm run dev:api
```

Wrangler normally serves the Worker at `http://localhost:8787`. Set `VITE_API_URL=http://localhost:8787` in the frontend environment when needed, then restart Vite after changing environment variables.

### Check and build

```bash
npm run build
npm run check:api
```

- `npm run build` runs the frontend TypeScript project build and Vite production build.
- `npm run check:api` type-checks the Worker project.

### D1 migrations

The SQL migrations are in `migrations/`. Apply them to the local database first, then to the intended remote database:

```bash
npx wrangler d1 migrations apply streamline-db --local
npx wrangler d1 migrations apply streamline-db --remote
```

Check the Cloudflare account and database target before applying remote migrations.

## Deployment

The frontend and API Worker deploy separately.

### Frontend

The Cloudflare Pages project builds the frontend with:

```bash
npm run build
```

Vite writes the static site to `dist/`. The Pages project is connected to the GitHub repository and production branch. **Pushing a commit to `main` updates the website automatically** through the Pages Git integration.

### API Worker

Changes to files under `worker/` or to `wrangler.jsonc` do not deploy the Worker just because they were pushed to GitHub. After making those changes, run this command on your computer from the repository root:

```bash
npm run deploy:api
```

This requires Wrangler to be authenticated to the correct Cloudflare account. A Worker deployment does not rebuild the Pages frontend, and a Pages deployment does not deploy the Worker.

The production Worker URL is `https://streamline-api.shahzilakhtar777.workers.dev`. The configured Twitch callback is:

```text
https://streamline-api.shahzilakhtar777.workers.dev/api/v1/integrations/twitch/callback
```

That exact callback must be registered in the Twitch Developer Console. Keep `ALLOWED_ORIGINS` aligned with the production Pages origin and only the preview origins that need API access.

## Data and migrations

SQL migrations are stored in `migrations/`:

- `0001_initial.sql`: application users, workspaces, workspace membership, connected accounts, OAuth state, stream session and metric foundations, and workspace settings.
- `0002_better_auth.sql`: Better Auth session, account, verification, and related schema changes.

The stream session and metric tables are a data model foundation. They do not mean that complete historical stream metrics are being collected and reported.

## Security and limitations

- Keep OBS WebSocket on a trusted local network. Do not port-forward it or expose it publicly.
- Keep OBS authentication enabled. The OBS password remains in the browser for the active connection.
- Keep Twitch client secrets, Better Auth secrets, and token-encryption keys in Worker secrets.
- Twitch provider tokens are encrypted with AES-GCM before being stored in D1.
- OAuth state is random, hashed before storage, expires after 10 minutes, and is consumed by the callback flow.
- The Worker checks workspace membership for workspace-scoped operations.
- CORS uses an explicit origin allowlist. Do not replace it with a wildcard.
- Remote control depends on the OBS computer keeping STREAMLINE open and connected.
- AI generation is subject to a limit of 40 writes per account per UTC day. Ready-made lines are used when AI is unavailable or the limit is reached.
- Analytics show current information. A complete historical session and metrics reporting pipeline is not implemented.
- Production email delivery is not configured. Email verification is not required by the current auth configuration.
- Google sign-in is optional and requires both Google credentials.
- Browser cookie policies can affect sessions because the Pages and Worker production URLs are on different sites.

## Repository structure

```text
streamline/
├── migrations/
│   ├── 0001_initial.sql
│   └── 0002_better_auth.sql
├── public/
│   ├── fonts/
│   └── streamline-wordmark.webp
├── src/
│   ├── components/
│   │   ├── AccountDialogs.tsx
│   │   ├── Avatar.tsx
│   │   ├── CatBuddy.tsx
│   │   ├── Dialog.tsx
│   │   ├── DotField.tsx
│   │   ├── Frame.tsx
│   │   ├── ObsConnection.tsx
│   │   ├── ObsForm.tsx
│   │   ├── Palette.tsx
│   │   ├── ProfileForm.tsx
│   │   ├── Rows.tsx
│   │   ├── Shell.tsx
│   │   ├── icons.tsx
│   │   └── ui.tsx
│   ├── hooks/
│   │   ├── useAccount.ts
│   │   ├── useObs.ts
│   │   ├── useRemote.ts
│   │   └── useTwitchSync.ts
│   ├── lib/
│   │   ├── api.ts
│   │   ├── audio.ts
│   │   ├── avatar.ts
│   │   ├── plan.ts
│   │   ├── ready.ts
│   │   └── relay.ts
│   ├── pages/
│   │   ├── Analytics.tsx
│   │   ├── Overview.tsx
│   │   ├── Producer.tsx
│   │   ├── Production.tsx
│   │   ├── SettingsPage.tsx
│   │   └── StreamDeck.tsx
│   ├── services/obsService.ts
│   ├── App.tsx
│   ├── main.tsx
│   ├── obsTest.tsx
│   ├── styles.css
│   └── types.ts
├── worker/
│   ├── auth.ts
│   ├── index.ts
│   ├── producer.ts
│   ├── relay.ts
│   └── tsconfig.json
├── BACKEND.md
├── CHANGELOG.md
├── index.html
├── package.json
├── vite.config.ts
└── wrangler.jsonc
```

## Project status

Version 0.6.0 includes profile editing, the AI Stream Producer, user-triggered Twitch channel updates, hideable desktop navigation, and the animated cat. The frontend and API remain separate deployments. See [CHANGELOG.md](CHANGELOG.md) for this release's changes.
