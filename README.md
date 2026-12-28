# STREAMLINE

**Creator Operations Command Centre**

STREAMLINE is a browser-based creator operations command centre designed to let streamers manage their production without constantly switching away from the game they are playing. It brings OBS controls, Twitch connectivity, channel status, stream preparation utilities, and workspace settings into one responsive dashboard. Streamline turns a phone or tablet into a second-screen control surface, letting creators monitor and control their stream while keeping their main display focused on the game, without needing a second monitor or dedicated control hardware.

The current repository is an evolving **v0.1.0 foundation**, not a finished SaaS platform. Direct browser-to-OBS control is implemented for supported local setups. Secure remote control from a separate phone, tablet, or computer is a key product goal, but that connection path is still under development. The frontend and API are deployed separately.

- **Production frontend:** https://streamline-9lo.pages.dev
- **API Worker:** https://streamline-api.shahzilakhtar777.workers.dev
- **Repository:** https://github.com/shazshu/streamline

## Contents

- [Purpose and vision](#purpose-and-vision)
- [The second-screen problem](#the-second-screen-problem)
- [Product features](#product-features)
- [Implementation status](#implementation-status)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [OBS integration](#obs-integration)
- [Twitch integration](#twitch-integration)
- [Authentication and workspaces](#authentication-and-workspaces)
- [API routes](#api-routes)
- [Data model](#data-model)
- [Local development](#local-development)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)
- [Security](#security)
- [Repository structure](#repository-structure)

## Purpose and vision

Streaming is more than going live. Creators prepare scenes and sources, check audio and output state, manage their channel, monitor a broadcast, and review performance. These activities are commonly split between OBS, a streaming platform dashboard, browser tabs, and utility tools.

STREAMLINE aims to provide one place to manage that workflow:

1. **Prepare:** configure the production environment and prepare stream metadata.
2. **Connect:** link the local OBS instance and the creator's Twitch account.
3. **Operate:** monitor broadcast state and issue production commands.
4. **Understand:** bring channel and production signals into one analytics surface.
5. **Scale:** support multiple creator workspaces and, eventually, durable stream history and richer team workflows.

The current code implements meaningful parts of this direction. The roadmap and database foundations should not be mistaken for shipped functionality.

## The second-screen problem

A streamer should not have to keep moving away from a game to check OBS, change a scene, adjust audio, or manage the broadcast. On a single-monitor setup, switching between a game and OBS can interrupt play and contribute to performance issues on some systems. Even with two monitors, keeping OBS visible and interacting with it can be distracting.

STREAMLINE is being built around a different workflow: keep the game on the main display and use a phone or iPad as a companion control surface. The creator should be able to check stream readiness, see production status, and trigger OBS actions from that separate device. This also gives creators without a second monitor another way to access their production controls.

The remote-device experience is a product goal, not a currently completed capability. The secure connection between a mobile device and OBS is still being developed. Until that work is complete, the existing direct browser-to-OBS connection has network and browser-security limitations.

## Product features

### Overview

The Overview dashboard shows stream, frame rate, dropped-frame and recording state, a live picture of the scene on program with stream and record controls, the OBS connection, links to the production tools, and a readiness checklist read from real state. Stream figures are sampled from OBS every two seconds. Scene pictures use the OBS `GetSourceScreenshot` request and can be turned off in Settings.

This is a live view of the current browser's OBS connection, not a historical reporting dashboard.

### AI Stream Producer

The producer accepts a game/category, a stream vibe, and notes about the planned stream. It generates a title and description using local deterministic rules and templates.

When Twitch is connected, generating a package also writes the title, category and tags to the channel through `PATCH /api/v1/integrations/twitch/channel`. OBS itself stores none of these; they belong to Twitch. This needs the `channel:manage:broadcast` permission, so accounts connected before it was requested must approve once more. Automatic updates can be turned off on the page.

**This is not currently generative AI.** No model inference service or external AI provider is called by this feature. The product-facing label describes the intended workflow, while the current implementation is a local rules/template engine.

### Production

With an active OBS connection, the application can:

- List program scenes and identify the current program scene.
- Switch the current program scene.
- List scene sources/items.
- Enable or disable source visibility.
- Lock or unlock scene items.
- Discover audio inputs and read mute/volume state.
- Change audio mute and volume.
- Start and stop stream output.
- Start and stop local recording.
- Read replay-buffer state and request a replay save when supported by OBS.

These commands are sent from the browser directly to the connected OBS instance. They do not pass through the Cloudflare Worker.

### Mobile remote control and an accessible control surface

STREAMLINE is being designed to let creators use an iPad or smartphone as a remote control surface for OBS. The intended workflow is to keep the game on the main display while using a separate mobile device to switch scenes, manage audio, monitor stream status, and control production without repeatedly moving away from the game. It also gives creators who do not own a second monitor another way to access their streaming controls.

Dedicated streaming control hardware can be useful, but it is an additional purchase that not every creator can justify. STREAMLINE aims to make common production controls available through devices many creators already own, reducing the need to buy dedicated hardware for everyday actions.

**Implementation status:** Mobile remote control is a core product goal and is still being completed. The secure remote connection between the mobile device and the computer running OBS is not yet implemented. STREAMLINE should not be considered a working remote OBS controller or a full replacement for an Elgato Stream Deck at this stage. Hardware integration, customizable physical keys, and a complete macro ecosystem are also not implemented.

### Analytics

The Analytics section combines information currently available from the Twitch and OBS integrations:

- Twitch channel identity and current broadcast state.
- Current Twitch viewer count and broadcast metadata when live.
- OBS output FPS and local production status when OBS is connected.

The frontend refreshes Twitch live data every 60 seconds while the Analytics page is active, the user is authenticated, and Twitch is connected. This is current/live status, not a persisted time-series analytics product. Historical charts and a complete stream-session reporting pipeline are not implemented end to end.

### Settings

Settings provides account/workspace context and Twitch connection management. It displays Twitch connection state and connected account details, and exposes connect, refresh, and disconnect actions. It also shows product/version and data-mode information.

Guest use is supported. Guest preferences are browser-local. Authenticated workspace and Twitch integration data use the Worker and D1.

## Implementation status

| Capability | Status | Notes |
|---|---|---|
| Responsive dashboard and navigation | Implemented | React UI, dark/light theme state, mobile navigation. |
| Overview dashboard | Implemented | Reflects current local OBS state. |
| Stream metadata helper | Implemented | Deterministic local rules/templates, not model inference. |
| OBS WebSocket connection | Implemented for direct browser-to-OBS use | Uses obs-websocket-js v5. |
| OBS scenes and sources | Implemented | Scene switching, source visibility and lock state. |
| OBS audio controls | Implemented in the current application | Input discovery, mute and volume controls. |
| OBS stream/record controls | Implemented | Commands sent to connected OBS. |
| Twitch OAuth | Implemented | Worker handles authorization and token storage. |
| Twitch connection status | Implemented | Workspace-scoped endpoint. |
| Twitch live channel data | Implemented | Current profile and stream data from Twitch Helix. |
| Email/password authentication | Implemented | Better Auth served by the Worker. |
| Google sign-in | Conditional | Enabled only when both Google OAuth credentials are configured. |
| Personal workspace provisioning | Implemented | Created on sign-up and ensured on email sign-in. |
| Additional workspaces | Implemented | Authenticated users can create and select workspaces. |
| Historical stream analytics | Schema foundation only | Tables exist; complete collection/reporting is not implemented. |
| Mobile/tablet remote OBS control | In development | Intended second-screen control experience; secure remote connection is not implemented yet. |
| Affordable software control surface | Product direction | Aims to make common OBS controls accessible without requiring dedicated control hardware. |
| Stream Deck hardware integration | Not implemented | No Elgato hardware or SDK integration is established. |
| Secure remote OBS relay | Not implemented | Browser currently connects directly to OBS. |
| Cross-device preference sync | Partial | Account/workspace data exists; many preferences remain local. |
| Generative AI provider | Not implemented | Metadata generation is deterministic and local. |

## Architecture

The system has two independently deployed parts: a static frontend and an API Worker.

~~~text
                       Creator's browser
                              |
                  Cloudflare Pages (HTTPS)
                  React + Vite application
                     /               \
                    /                 \
          Local OBS WebSocket      HTTPS API requests
          ws://host:4455                 |
               |                Cloudflare Worker
          OBS Studio             /      |       \
                            Better Auth D1    Twitch API
                             sessions data   OAuth/Helix
~~~

### Frontend

The Vite-built React application is hosted as a static site on Cloudflare Pages. It owns the UI, browser-local preferences, and direct OBS WebSocket client.

The API base URL is read from VITE_API_URL. If unset, the current code falls back to http://localhost:8787, which is intended for local development rather than production.

### API Worker

The Cloudflare Worker is configured in wrangler.jsonc. It handles Better Auth requests, workspace operations, Twitch OAuth, Twitch connection status, Twitch live data, disconnect/revocation, CORS, and health checks.

### Database

Cloudflare D1 is bound to the Worker as DB. It stores account/workspace records, provider connection metadata, OAuth state, and the schema foundation for stream sessions and metrics. Twitch provider tokens are encrypted by the application before storage.

### Current and intended connection models

Today, OBS is a local desktop application and the browser creates a WebSocket connection directly to it. The OBS password is not sent to the Streamline Worker. This keeps local production traffic separate from account and Twitch API traffic.

The intended experience is broader: a creator opens STREAMLINE on a phone or tablet, connects to the OBS instance running on their gaming computer, and uses the mobile device as a remote control surface. This requires a secure, authenticated connection path between the remote device and the local OBS instance.

A hosted HTTPS frontend connecting to a local or LAN ws:// endpoint can encounter browser mixed-content and local-network restrictions. Remote-device access is not guaranteed by the current implementation. There is no secure local companion/relay deployed yet.

## Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 18 | UI and application state. |
| Language | TypeScript | Frontend and Worker implementation. |
| Build tooling | Vite 6 | Development server and production build. |
| Icons | lucide-react | Interface iconography. |
| OBS client | obs-websocket-js v5 | Browser-to-OBS WebSocket client. |
| API runtime | Cloudflare Workers | Server-side HTTP API and OAuth handling. |
| Worker tooling | Wrangler 4 | Local Worker development and deployment. |
| Database | Cloudflare D1 | SQLite-compatible persistence. |
| Authentication | Better Auth | Email/password sessions and optional Google provider. |
| Streaming platform | Twitch OAuth 2.0 and Twitch Helix | Account authorization, profile and live stream data. |
| Cryptography | Web Crypto API | AES-GCM token encryption and SHA-256 state hashing. |
| Hosting | Cloudflare Pages | Static frontend hosting. |

Dependency versions and scripts are defined in package.json.

## OBS integration

### Connection model

The frontend imports obs-websocket-js and creates an OBS WebSocket client in the browser. The default endpoint is:

~~~text
ws://127.0.0.1:4455
~~~

This works when the browser and OBS run on the same computer and OBS WebSocket is listening on its default port. For another device, the address must use the computer's reachable LAN address, subject to network and browser security restrictions.

### OBS setup

1. Open OBS Studio.
2. Open **Tools → WebSocket Server Settings**.
3. Enable the WebSocket server.
4. Confirm the configured port, commonly 4455.
5. Keep authentication enabled and set a password.
6. Enter the WebSocket address and password in STREAMLINE.
7. Connect.

Do not expose the OBS WebSocket port directly to the public internet.

### Connection lifecycle

The current main application:

1. Sets the state to connecting.
2. Creates an OBSWebSocket client.
3. Calls connect(address, password, { rpcVersion: 1 }).
4. Requests the scene list, stream status, recording status and OBS stats.
5. Reads replay-buffer status when available.
6. Reads scene items and audio input state.
7. Updates application state and marks the connection connected.
8. Subscribes to OBS events for scene changes, stream/record state, stats, source visibility/lock changes, and audio changes.

The OBS endpoint is saved in browser localStorage under streamline-obs-host. A reconnect preference is also stored. The OBS password is deliberately not persisted; it is held in application memory and must be entered again after a reload.

### Important limitation

The current connection flow does not apply a robust application-level timeout around the initial WebSocket handshake and initialization requests. If a browser cannot complete the connection, the interface can remain in the connecting state.

A localhost connection on a laptop does not prove that an iPad can reach the same OBS instance. A hosted HTTPS page connecting to ws:// can be blocked by browser mixed-content or local-network policies. The remote-device connection path needs a secure local companion or relay design.

The repository also contains src/services/obsService.ts as a reusable OBS service abstraction. The main application has its own OBS client/state flow in src/App.tsx. Do not assume every operation in the service abstraction is the active UI call path; inspect the current application before modifying OBS behavior.

## Twitch integration

### Authorization flow

Twitch is connected through the Cloudflare Worker. The browser does not receive the Twitch client secret.

1. The authenticated frontend requests the Worker Twitch connect endpoint.
2. The Worker validates the Streamline session and resolves the active workspace.
3. The Worker generates a cryptographically random OAuth state value.
4. The Worker stores a SHA-256 hash of the state with the user, workspace, redirect URI and expiry.
5. The Worker returns an authorization URL for the browser to open at Twitch.
6. Twitch redirects the authorization code and state to the configured Worker callback.
7. The Worker validates and consumes the state, exchanges the code for tokens, validates the token, and retrieves the Twitch profile.
8. Access and refresh tokens are encrypted before being stored in D1.
9. The frontend returns to STREAMLINE and refreshes connection status for the active workspace.

OAuth state expires after 10 minutes. The callback URL must exactly match the URL registered in the Twitch Developer Console.

### Token security and refresh

The Worker uses AES-GCM through Web Crypto. The encryption key is a 32-byte key represented as 64 hexadecimal characters and supplied as the Worker secret TWITCH_TOKEN_ENCRYPTION_KEY. D1 stores ciphertext rather than plaintext provider tokens.

When an access token is expired or within 60 seconds of expiry, the Worker attempts to refresh it using the encrypted refresh token and stores the refreshed token material encrypted. The Worker also supports disconnect/revocation.

### Twitch data

The live endpoint retrieves the connected channel profile and current stream information from Twitch Helix. Returned stream fields include title, game/category, viewer count, start time, language, thumbnail URL and mature flag where available.

The current implementation does not provide Twitch chat, follower/subscriber reporting, moderation, channel editing, or historical Twitch analytics.

## Authentication and workspaces

Better Auth is configured in worker/auth.ts and served under /api/auth.

Current behavior includes:

- Email/password sign-up and sign-in.
- Session lookup and sign-out.
- Optional Google sign-in when both Google OAuth credentials are configured.
- Secure, HTTP-only cookies configured with SameSite=None and Secure.
- Automatic personal workspace creation on user creation.
- A sign-in hook that ensures an existing account also has a personal workspace.

Guest use is supported. Guest preferences are browser-local and do not represent a server-backed account session.

Authenticated users can list workspaces and create additional workspaces. Workspace membership is checked by the Worker before workspace-scoped operations. The frontend stores the active workspace ID in localStorage and sends it in the X-Workspace-Id header for relevant integration requests.

The frontend and API production URLs are on different sites. Browser cookie policies can therefore affect session persistence. Safari cross-site tracking prevention may block or partition the session cookie depending on browser context and settings. A same-site custom-domain deployment or revised session architecture may be needed for reliable cross-browser behavior.

## API routes

In addition to Better Auth's /api/auth/* endpoints, the Worker implements:

| Method | Path | Purpose |
|---|---|---|
| GET | /api/v1/health | Worker health check. |
| GET | /api/v1/workspaces | List the authenticated user's workspaces. |
| POST | /api/v1/workspaces | Create a workspace. |
| GET | /api/v1/integrations/twitch/connect | Start Twitch OAuth authorization. |
| GET | /api/v1/integrations/twitch/callback | Handle Twitch OAuth callback. |
| GET | /api/v1/integrations/twitch/status | Read Twitch connection status for the active workspace. |
| GET | /api/v1/integrations/twitch/live | Retrieve current Twitch channel and stream data. |
| PATCH | /api/v1/integrations/twitch/channel | Set the channel's title, category and tags. |
| POST | /api/v1/integrations/twitch/disconnect | Revoke/remove the Twitch connection. |
| Various | /api/auth/* | Better Auth endpoints, including sign-up, sign-in, session and sign-out. |

The Worker returns JSON responses with request metadata and structured errors. CORS is restricted to exact origins in ALLOWED_ORIGINS and supports credentialed requests.

## Data model

SQL migrations are stored in migrations/.

### Initial application schema

- **users:** creator identity and profile fields.
- **workspaces:** independent creator workspaces.
- **workspace_members:** workspace membership and role (owner, admin, editor, viewer).
- **connected_accounts:** provider account identity and encrypted token fields, scoped to a workspace.
- **oauth_states:** short-lived, single-use OAuth transaction state.
- **stream_sessions:** intended records for Twitch or local OBS stream sessions.
- **stream_metrics:** intended timestamped viewer, bitrate, FPS and dropped-frame metrics.
- **workspace_settings:** workspace-scoped JSON settings.

### Better Auth schema

The second migration adds email verification to users and Better Auth's session, account and verification tables.

The stream_sessions and stream_metrics tables establish a persistence model for future analytics. Their presence does not mean the current product is already writing complete stream history to them.

## Local development

### Requirements

- Node.js 20 or newer.
- npm.
- Cloudflare account for Worker and D1 work.
- OBS Studio with WebSocket server enabled for OBS testing.
- Twitch Developer application credentials for Twitch OAuth testing.

### Install

From the repository root:

~~~bash
npm install
~~~

### Run the frontend

~~~bash
npm run dev
~~~

Vite normally serves the frontend at http://localhost:5173.

### Run the Worker

In a separate terminal:

~~~bash
npm run dev:api
~~~

Wrangler normally serves the Worker at http://localhost:8787.

Set VITE_API_URL=http://localhost:8787 in the frontend environment when needed. Restart Vite after changing environment variables.

### Build and type-check

~~~bash
npm run build
npm run check:api
~~~

- npm run build runs the TypeScript project build and Vite production build.
- npm run check:api type-checks the Worker project.

### D1 migrations

Apply migrations to the intended local or remote D1 database using Wrangler:

~~~bash
npx wrangler d1 migrations apply streamline-db --local
npx wrangler d1 migrations apply streamline-db --remote
~~~

Confirm the Cloudflare account and target database before applying a remote migration.

## Configuration

### Frontend

| Variable | Purpose |
|---|---|
| VITE_API_URL | Base URL for the Worker API. Defaults to the live Worker in published builds and to http://localhost:8787 in development. |

Vite exposes variables prefixed with VITE_ to browser code. Never put secrets in frontend environment variables.

### Worker variables and secrets

| Name | Purpose |
|---|---|
| ALLOWED_ORIGINS | Comma-separated exact frontend origins allowed by CORS and Better Auth trusted-origin configuration. The first one is where people return after connecting Twitch. |
| TWITCH_REDIRECT_URI | Exact Twitch OAuth callback URL. |
| BETTER_AUTH_URL | Canonical Worker auth base URL. |
| BETTER_AUTH_SECRET | Better Auth signing/encryption secret. |
| MIGRATION_SECRET | Secret used by the migration-preview route. |
| TWITCH_CLIENT_ID | Twitch application client ID. |
| TWITCH_CLIENT_SECRET | Twitch application client secret. |
| TWITCH_TOKEN_ENCRYPTION_KEY | 32-byte AES-GCM key represented as 64 hexadecimal characters. |
| GOOGLE_CLIENT_ID | Optional Google OAuth client ID. |
| GOOGLE_CLIENT_SECRET | Optional Google OAuth client secret. |

The D1 database is bound to the Worker as DB in wrangler.jsonc. Set sensitive values using Wrangler secrets or the Cloudflare dashboard. Never commit real secret values, provider tokens, passwords, or local environment files.

## Deployment

The frontend and Worker are deployed independently.

### Frontend: Cloudflare Pages

The production frontend is hosted at:

~~~text
https://streamline-9lo.pages.dev
~~~

Build command:

~~~bash
npm run build
~~~

Vite generates the static output in dist. Configure the Pages project to build the intended branch and publish dist. Set VITE_API_URL to the deployed Worker URL at build time.

### API: Cloudflare Worker

The Worker is configured in wrangler.jsonc. Deploy from the repository root:

~~~bash
npm run deploy:api
~~~

The production Worker URL currently used by the frontend is:

~~~text
https://streamline-api.shahzilakhtar777.workers.dev
~~~

The production Twitch callback is:

~~~text
https://streamline-api.shahzilakhtar777.workers.dev/api/v1/integrations/twitch/callback
~~~

Register that exact callback URL in the Twitch Developer Console. Keep ALLOWED_ORIGINS synchronized with the production Pages origin and any preview origins that genuinely need access. Do not use wildcard origins.

A frontend deployment does not deploy the Worker, and a Worker deployment does not rebuild the frontend. Deploy the component that changed.

## Known limitations

1. **Remote OBS connectivity is still in development.** The intended workflow is to control OBS on a gaming computer from STREAMLINE running on a phone, iPad, or another device. Direct browser-to-OBS works in supported local setups, but a hosted HTTPS page connecting to a remote device's ws:// endpoint can be blocked by browser mixed-content or local-network policies. No secure WebSocket relay or local companion service is deployed yet.
2. **OBS connection timeout and failure UX need improvement.** The main UI sets connecting before awaiting the WebSocket handshake and initialization calls. The sequence is not bounded by a robust timeout, so a stalled attempt can leave the UI showing Connecting.
3. **OBS is browser-session scoped.** The Worker does not proxy OBS commands. The browser must reach the OBS host and port directly.
4. **Analytics are primarily live/current.** D1 has stream-session and metric tables, but a complete collection and historical reporting pipeline is not implemented.
5. **The metadata producer is not generative AI.** It uses deterministic local logic.
6. **Stream Deck is not integrated with hardware.** A navigation entry exists, but the repository does not implement a device/SDK connection.
7. **Cross-device preferences are partial.** The active workspace and OBS endpoint are stored locally. The OBS password is not persisted. Not every UI preference is synchronized.
8. **Safari cross-site session behavior may vary.** The Pages and Worker URLs are on different sites, and browser privacy protections can interfere with cross-site cookies and session restoration.
9. **Production email delivery is not configured.** The Better Auth verification callback logs a verification URL in local development and warns that production delivery is not configured. Email/password auth is enabled with requireEmailVerification set to false.
10. **Google authentication is conditional.** It is registered only when both Google OAuth credentials are present.
11. **OBS stats are live only.** FPS, dropped frames, bitrate and time live are sampled while OBS is connected. They are not stored, so there is no session history.
12. **OBS logic overlaps.** src/services/obsService.ts is a reusable abstraction, while src/App.tsx also has its own OBS client/state flow. Inspect the active app path before changing behavior.

## Security considerations

- Keep OBS WebSocket on a trusted local network. Do not port-forward it or expose it publicly.
- Keep OBS authentication enabled and use a strong password.
- The OBS password is held in frontend memory for the active connection and is not sent to the Worker.
- Twitch client secrets and token-encryption keys belong only in Worker secrets.
- Twitch access and refresh tokens are encrypted with AES-GCM before D1 storage.
- OAuth state is random, hashed before storage, expires after 10 minutes, and is consumed by the callback flow.
- The Worker checks authenticated workspace membership before workspace-scoped operations.
- CORS uses an explicit origin allowlist. Do not replace it with a wildcard when credentialed requests are used.
- Never commit credentials, tokens, passwords, or secret environment files.

## Repository structure

~~~text
streamline/
├── migrations/
│   ├── 0001_initial.sql       # Workspace, integration and analytics schema
│   └── 0002_better_auth.sql   # Better Auth schema additions
├── public/                    # Static public assets
├── src/
│   ├── App.tsx                # App shell, dialogs and command list
│   ├── components/            # Shared UI, sidebar, command palette, dot background
│   ├── hooks/
│   │   ├── useAccount.ts      # Session, workspaces and Twitch
│   │   └── useObs.ts          # OBS connection, state, sampling and commands
│   ├── lib/                   # API helper, readiness checks and stream templates
│   ├── pages/                 # One file per page
│   ├── main.tsx               # React entry point
│   ├── obsTest.tsx            # OBS test UI/module
│   ├── services/
│   │   └── obsService.ts      # OBS abstraction used by the OBS test page
│   ├── styles.css             # Design tokens and all styling
│   └── types.ts               # Shared types
├── worker/
│   ├── auth.ts                # Better Auth configuration and workspace hooks
│   ├── index.ts               # Worker API, Twitch OAuth and workspace routes
│   └── tsconfig.json          # Worker TypeScript configuration
├── BACKEND.md                 # Backend foundation notes
├── index.html                 # Vite HTML entry point
├── package.json               # Scripts and dependencies
├── vite.config.ts             # Vite configuration
└── wrangler.jsonc             # Worker and D1 configuration
~~~

## Project status

STREAMLINE currently has a deployed frontend, a separately deployed Worker, direct OBS integration, Better Auth account flows, workspace provisioning, and Twitch OAuth/live status integration.

The next major engineering step is a secure, authenticated local companion/relay architecture that makes the second-screen workflow reliable across devices. The product direction is to give creators practical remote production controls from a phone or tablet, reduce the need to switch away from a game, and make common control features accessible without requiring a dedicated hardware deck. Historical analytics, hardware Stream Deck support, and actual AI inference remain separate product milestones.
