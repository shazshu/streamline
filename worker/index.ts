interface Env {
  ALLOWED_ORIGINS?: string;
}

const API_PREFIX = "/api/v1";
const DEFAULT_DEVELOPMENT_ORIGIN = "http://localhost:5173";

function allowedOrigins(env: Env): Set<string> {
  const configured = env.ALLOWED_ORIGINS
    ?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  // Local development works out of the box. Production should explicitly
  // configure ALLOWED_ORIGINS to the deployed frontend origin(s).
  return new Set(configured?.length ? configured : [DEFAULT_DEVELOPMENT_ORIGIN]);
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
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }

  return new Response(JSON.stringify({
    ...body,
    meta: {
      requestId,
      timestamp: new Date().toISOString(),
    },
  }), { status, headers });
}

function errorResponse(
  code: string,
  message: string,
  status: number,
  requestId: string,
  origin?: string,
): Response {
  return jsonResponse({
    error: { code, message },
  }, status, requestId, origin);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestId = crypto.randomUUID();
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

    if (request.method === "OPTIONS") {
      const headers = new Headers({
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, X-Request-Id",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin",
      });

      if (origin) headers.set("Access-Control-Allow-Origin", origin);

      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    const responseOrigin = origin && origins.has(origin) ? origin : undefined;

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

      return jsonResponse({
        data: {
          status: "ok",
          service: "streamline-api",
          apiVersion: "v1",
        },
      }, 200, requestId, responseOrigin);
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
