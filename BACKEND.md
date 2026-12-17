# STREAMLINE backend foundation

## Architecture

The API is a separate Cloudflare Worker. The existing Vite/React frontend remains a static application and is not changed by this milestone.

- Runtime: Cloudflare Workers
- Language: TypeScript
- API prefix: `/api/v1`
- First route: `GET /api/v1/health`
- Persistence: not configured yet
- Authentication: not configured yet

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

## Next milestones

1. Add D1 and define the multi-user data model.
2. Add authentication and session management.
3. Implement Twitch OAuth with server-side token storage.
4. Add user/workspace ownership checks to all persisted resources.
5. Integrate OBS session reporting and the local companion strategy.
