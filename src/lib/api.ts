const LIVE_API = 'https://streamline-api.shahzilakhtar777.workers.dev';

/** A published build always talks to the live server, even if VITE_API_URL was not set. */
export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? LIVE_API : 'http://localhost:8787');

export class ApiError extends Error {
  constructor(message: string, readonly code: string) { super(message); }
}

/** Calls the Worker with the session cookie and turns any failure into a readable Error. */
export async function api<T = any>(path: string, fallback: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { credentials: 'include', cache: 'no-store', ...init });
  } catch {
    throw new Error(`${fallback} The STREAMLINE server did not respond.`);
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result?.error) throw new ApiError(result?.error?.message || result?.message || fallback, String(result?.error?.code ?? result?.code ?? ''));
  return result as T;
}

export const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
