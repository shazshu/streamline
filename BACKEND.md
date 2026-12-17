# STREAMLINE backend foundation

## Architecture

The API is a separate Cloudflare Worker. The existing Vite/React frontend remains a static application and is not changed by this milestone.

- Runtime: Cloudflare Workers
- Language: TypeScript
- API prefix: `/api/v1`
- First route: `GET /api/v1/health`
- Database: Cloudflare D1 (schema migration prepared; database binding not provisioned yet)
- Authentication: not implemented yet

The API is intentionally separate from the static frontend deployment. The frontend will call the Worker over HTTPS once the API is deployed and its exact frontend origin is allowlisted.

## Local development

Install dependencies from the repository root:

```bash
npm install
npm run dev:api
```

Wrangler starts a local Worker, normally at `http://localhost:8787`.

Check the health route:

```bash
curl http://localhost:8787/api/v1/health
```

The local API allows the Vite development origin `http://localhost:5173` by default.

## Database setup

The initial multi-user schema is in `migrations/0001_initial.sql`. It prepares these entities:

- `users`: individual creator accounts.
- `workspaces`: independent creator workspaces.
- `workspace_members`: workspace membership and role-based access.
- `connected_accounts`: provider accounts connected to a workspace.
- `oauth_states`: short-lived OAuth transaction state.
- `stream_sessions`: historical stream sessions.
- `stream_metrics`: timestamped metrics belonging to a session.
- `workspace_settings`: workspace-scoped preferences.

Provision D1 from the repository root after authenticating Wrangler with the correct Cloudflare account:

```bash
npx wrangler d1 create streamline-db
```

Cloudflare returns a database ID. Add the following binding to the top-level object in `wrangler.jsonc`, replacing the example ID with the real ID returned by Cloudflare:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "streamline-db",
    "database_id": "PASTE_THE_REAL_DATABASE_ID_HERE",
    "migrations_dir": "migrations"
  }
]
```

Then apply the migration to the local database first:

```bash
npx wrangler d1 migrations apply streamline-db --local
```

After verifying the local schema, apply it to the remote database:

```bash
npx wrangler d1 migrations apply streamline-db --remote
```

Do not commit database credentials, OAuth client secrets, encryption keys, access tokens, or refresh tokens. D1 stores OAuth tokens only as application-encrypted ciphertext. The encryption key must be stored as a Worker secret, never in source control.

The migration is a schema foundation only. The API does not read or write these tables until database access and authorization are implemented in a later step.

## Production configuration

Before connecting the deployed frontend, set the Worker variable `ALLOWED_ORIGINS` to a comma-separated list of exact frontend origins, for example:

```text
https://your-production-frontend.example
https://your-preview-frontend.example
```

Do not include paths or trailing slashes. Do not use a wildcard origin. Configure this variable in the Cloudflare Worker settings or the Wrangler configuration for each environment.

Deploy the API separately from the existing Pages frontend:

```bash
npm run deploy:api
```

This requires Wrangler authentication for the Cloudflare account. No credentials or tokens belong in source control.

## Current API contract

`GET /api/v1/health`

Success response:

```json
{
  "data": {
    "status": "ok",
    "service": "streamline-api",
    "apiVersion": "v1"
  },
  "meta": {
    "requestId": "request-uuid",
    "timestamp": "ISO-8601 timestamp"
  }
}
```

Unknown routes return a structured `404`. Unsupported methods return `405`. Browser origins outside the allowlist are rejected.

## Security and tenancy rules

- Every user-owned record must be scoped through a workspace membership check on the server.
- Never trust a `user_id` or `workspace_id` supplied by the browser without verifying the authenticated user's membership and role.
- Encrypt provider tokens before writing them to D1. Never return provider tokens to the browser.
- OAuth state must be single-use, expire quickly, and be validated server-side.
- OBS WebSocket credentials remain local to the streamer's machine. They must not be sent to this API.

## Next milestones

1. Provision D1 and bind it to the Worker.
2. Add authentication and secure session management.
3. Implement Twitch OAuth with encrypted server-side token storage.
4. Add workspace membership and authorization checks to every persisted resource.
5. Integrate OBS session reporting and the local companion strategy.
6. Build analytics queries on top of stored stream sessions and metrics.
