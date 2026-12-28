import { DurableObject } from "cloudflare:workers";

/**
 * Passes messages between one person's devices.
 *
 * A "host" is a computer that is connected to OBS. A "remote" is a phone, tablet or
 * other computer that controls it. Each account has its own relay, chosen by the Worker
 * from a signed ticket, so devices of different accounts can never meet. Messages are never stored.
 */

type Role = "host" | "remote";
interface Member {
  id: string;
  role: Role;
  since: number;
}

const MAX_REMOTES = 12;
const MAX_HOSTS = 6;
const TICKET_TTL_MS = 60_000;
export const RELAY_PROTOCOL = "streamline";

export class ObsRelay extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    // Answered by the platform, so an idle relay can sleep.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /** Counts today's AI writes for this account, so one person cannot use up the shared daily allowance. */
  async takeAiWrite(limit: number): Promise<boolean> {
    const day = new Date().toISOString().slice(0, 10);
    const used = await this.ctx.storage.get<{ day: string; count: number }>("ai-writes");
    const count = used?.day === day ? used.count : 0;
    if (count >= limit) return false;
    await this.ctx.storage.put("ai-writes", { day, count: count + 1 });
    return true;
  }

  async fetch(request: Request): Promise<Response> {
    const role: Role = request.headers.get("X-Relay-Role") === "host" ? "host" : "remote";
    if (this.members(role).length >= (role === "host" ? MAX_HOSTS : MAX_REMOTES)) {
      return new Response("Too many devices are connected.", { status: 429 });
    }

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ id: crypto.randomUUID(), role, since: Date.now() } satisfies Member);
    this.announce();

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": RELAY_PROTOCOL },
    });
  }

  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): void {
    if (typeof raw !== "string") return;
    const sender = ws.deserializeAttachment() as Member | null;
    if (!sender) return;

    let message: Record<string, unknown>;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }

    if (sender.role === "remote") {
      if (message.t !== "req") return;
      const host = this.activeHost();
      if (!host) {
        this.send(ws, { t: "res", id: message.id, ok: false, error: "Your computer is not connected." });
        return;
      }
      this.send(host.ws, { t: "req", from: sender.id, id: message.id, type: message.type, data: message.data });
      return;
    }

    // Only the computer in charge may speak for OBS.
    if (this.activeHost()?.ws !== ws) return;
    if (message.t === "res") {
      const target = this.members("remote").find((item) => item.member.id === message.to);
      if (target) {
        this.send(target.ws, { t: "res", id: message.id, ok: message.ok, data: message.data, error: message.error });
      }
    } else if (message.t === "evt") {
      const event = JSON.stringify({ t: "evt", name: message.name, data: message.data });
      for (const item of this.members("remote")) this.sendRaw(item.ws, event);
    }
  }

  webSocketClose(ws: WebSocket): void {
    this.leave(ws);
  }

  webSocketError(ws: WebSocket): void {
    this.leave(ws);
  }

  private leave(ws: WebSocket): void {
    try {
      ws.close(1000);
    } catch {
      // Already closed.
    }
    this.announce(ws);
  }

  private members(role: Role, except?: WebSocket) {
    return this.ctx.getWebSockets(role)
      .filter((ws) => ws !== except && ws.readyState === 1)
      .map((ws) => ({ ws, member: ws.deserializeAttachment() as Member }));
  }

  /** The computer that connected most recently. If it leaves, the previous one takes over. */
  private activeHost(except?: WebSocket) {
    return this.members("host", except).sort((a, b) => b.member.since - a.member.since)[0];
  }

  private announce(except?: WebSocket): void {
    const active = this.activeHost(except);
    const remotes = this.members("remote", except);
    for (const { ws } of remotes) this.send(ws, { t: "status", host: active?.member.id ?? null });
    for (const { ws } of this.members("host", except)) {
      this.send(ws, { t: "status", active: ws === active?.ws, remotes: remotes.length });
    }
  }

  private send(ws: WebSocket, message: unknown): void {
    this.sendRaw(ws, JSON.stringify(message));
  }

  private sendRaw(ws: WebSocket, message: string): void {
    try {
      ws.send(message);
    } catch {
      // A closing socket is handled by webSocketClose.
    }
  }
}

/* ---------- Tickets: a short-lived signed pass, because a WebSocket cannot carry custom headers ---------- */

const encoder = new TextEncoder();
const toText = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

const ticketKey = (secret: string) =>
  crypto.subtle.importKey("raw", encoder.encode(`streamline-relay-ticket:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function createTicket(userId: string, role: Role, secret: string): Promise<string> {
  const payload = encoder.encode(JSON.stringify({ u: userId, r: role, e: Date.now() + TICKET_TTL_MS }));
  const signature = await crypto.subtle.sign("HMAC", await ticketKey(secret), payload);
  return `${toText(payload)}.${toText(new Uint8Array(signature))}`;
}

export async function readTicket(ticket: string, secret: string): Promise<{ userId: string; role: Role } | null> {
  try {
    const [payloadText, signatureText] = ticket.split(".");
    const payload = toBytes(payloadText);
    if (!await crypto.subtle.verify("HMAC", await ticketKey(secret), toBytes(signatureText), payload)) return null;
    const value = JSON.parse(new TextDecoder().decode(payload)) as { u: string; r: string; e: number };
    if (!value.u || value.e < Date.now() || (value.r !== "host" && value.r !== "remote")) return null;
    return { userId: value.u, role: value.r };
  } catch {
    return null;
  }
}
