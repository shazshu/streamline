# STREAMLINE — Creator Operations Command Centre

A browser-based streaming workflow application. This repository is the first implementation foundation (v0.1.0), not a finished SaaS product.

## Current implementation

- Multi-section responsive dashboard: Overview, AI Stream Producer, Production, Analytics, Settings.
- User-provided STREAMLINE wordmark included in `public/streamline-wordmark.webp`.
- OBS WebSocket v5 connection flow using `obs-websocket-js`.
- Reads OBS scene list, current program scene, stream/record state and basic output FPS / skipped-frame stats.
- Sends OBS start/stop stream, start/stop recording and scene-switch commands.
- Local deterministic stream metadata helper. This is explicitly not represented as a generative AI model.
- OBS endpoint preference saved in the current browser's local storage. Password is held in app memory only.
- Responsive layout and mobile navigation.

## Not implemented yet

- Twitch OAuth, chat, channel editing, follower/subscriber data and Twitch analytics.
- Audio mixer source discovery, mute and volume controls.
- Reliable stream bitrate sampling and session history.
- Cross-device user accounts and cloud persistence.
- Actual AI inference. The current metadata helper is a free local rules/template engine.
- Production-grade local OBS bridge / deployment hardening.

## Run locally

Requires Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`.

## OBS connection

1. Open OBS Studio on the same computer as the browser.
2. In OBS, open **Tools → WebSocket Server Settings**.
3. Enable the WebSocket server. The default port is `4455`.
4. Set an authentication password in OBS and enter it in STREAMLINE, or disable authentication only on a trusted local machine.
5. In STREAMLINE, connect to `ws://127.0.0.1:4455`.

A hosted HTTPS page connecting to a local WebSocket endpoint must be tested in the target browser. Browser mixed-content and local-network policies can differ. If direct browser-to-OBS connectivity is blocked, the next implementation step is a small local companion bridge on the streamer's machine. Do not expose OBS WebSocket directly to the public internet.

## Free deployment direction

The frontend can be deployed as a static Vite site on a free static-hosting tier such as Cloudflare Pages. Twitch OAuth and any server-side secrets will require a separate serverless function/worker. Verify the current provider free-tier limits before deployment; this project does not assume unlimited free usage.

## Build

```bash
npm run build
```

## Security notes

- Never publish OBS WebSocket passwords, Twitch client secrets, OAuth tokens, or `.env` files.
- Do not expose OBS WebSocket to the public internet.
- Use Twitch's official OAuth flow for account access; never ask the user to paste access tokens into the UI.
