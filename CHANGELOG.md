# Changelog

## 0.6.0 - 2026-12-28

### Added

- **User profile:** Signed-in users can set a profile name in Settings. The name must be 2 to 40 characters. Users can add, change, or remove a profile picture. The browser crops the picture to a centred 256 by 256 pixel square before it is saved with the user.
- **AI Stream Producer:** Signed-in users can request stream titles, a description, and tags through Cloudflare Workers AI. The Worker tries `gpt-oss-120b` first and `llama-3.3-70b` as the fallback. The limit is 40 AI writes per account per day. Guests, failed AI requests, and requests over the limit use ready-made lines. Signed-in users see a notice when the producer falls back. The producer includes nine vibes, and the selected title can be edited.
- **User-controlled Twitch update:** The selected title, category, and tags are sent to Twitch only when the user presses **Update Twitch**. Generating or editing a package does not update the channel automatically.
- **Hideable navigation:** A top bar control hides or shows the left navigation on screens wider than 900 pixels. The browser remembers the choice. Stream Deck uses a more compact layout while the menu is hidden.
- **Animated cat:** The cat can walk, sit, blink, follow the pointer with its eyes, sleep, and jump when clicked. It remains still when reduced motion is preferred.

### Technical notes

- Profile UI: `src/components/ProfileForm.tsx`.
- Browser-side avatar crop and resize: `src/lib/avatar.ts`.
- Profile validation and persistence integration: `worker/auth.ts`.
- AI endpoint: `POST /api/v1/producer/write`.
- AI generation: `worker/producer.ts`.
- AI quota and ready-made fallback: `src/lib/plan.ts` and the Worker relay Durable Object.
- Producer interface: `src/pages/Producer.tsx`.
- Explicit Twitch update action: `src/hooks/useTwitchSync.ts`.
- Hideable navigation: `src/App.tsx` and `src/components/Shell.tsx`.
- Cat animation: `src/components/CatBuddy.tsx`.
