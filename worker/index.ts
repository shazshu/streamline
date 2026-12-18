
import { createAuth, createAuthOptions } from "./auth";
import { getMigrations } from "better-auth/db/migration";

interface Env {
  ALLOWED_ORIGINS?: string;
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  MIGRATION_SECRET: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

const API_PREFIX = "/api/v1";
const AUTH_PREFIX = "/api/auth";
const MIGRATION_PREVIEW_PATH = "/__dev/migration-preview";
const DEFAULT_DEVELOPMENT_ORIGIN = "http://localhost:5173";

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

function addCorsHeaders(
  headers: Headers,
  origin: string,
): void {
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

  if (origin) {
    addCorsHeaders(headers, origin);
  }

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
    {
      error: { code, message },
    },
    status,
    requestId,
    origin,
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestId = crypto.randomUUID();
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") ?? undefined;
    const origins = allowedOrigins(env);

    // Reject requests from untrusted browser origins.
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

    // Handle browser preflight requests before routing to Better Auth.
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
        requestedHeaders || "Content-Type, Authorization, X-Request-Id",
      );

      if (responseOrigin) {
        addCorsHeaders(headers, responseOrigin);
      }

      return new Response(null, {
        status: 204,
        headers,
      });
    }

    // Local-only, secret-protected Better Auth migration preview.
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

      const authorization = request.headers.get("Authorization");
      const expectedAuthorization = `Bearer ${env.MIGRATION_SECRET}`;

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

    // Route Better Auth requests to the authentication handler.
    if (
      url.pathname === AUTH_PREFIX ||
      url.pathname.startsWith(`${AUTH_PREFIX}/`)
    ) {
      const auth = createAuth(env);
      const response = await auth.handler(request);

      // Ensure browser requests receive the correct credentialed CORS headers.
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

    // Health endpoint.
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
