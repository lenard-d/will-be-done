import { randomUUID } from "node:crypto";
import { calendarScope } from "./client";
import type { GoogleEvent } from "./events";

type Failure = {
  status: number;
  reason: string;
  /** The change is stored, but the answer does not arrive. */
  afterChange?: boolean;
};
type StoredEvent = Omit<GoogleEvent, "status"> & { status: string };

/**
 * A Google on this machine for tests: consent page, tokens and the calendar
 * calls that the app uses. It keeps the rules that matter here: ids stay taken
 * after a delete, and a token stops working when access is taken back.
 */
export function startFakeGoogle({ port = 0 } = {}) {
  const calendars = new Map<
    string,
    { summary: string; timeZone: string; events: Map<string, StoredEvent> }
  >();
  const codes = new Map<string, string>();
  const refreshTokens = new Set<string>();
  const accessTokens = new Map<string, string>();
  const failures: Failure[] = [];
  const requests: string[] = [];
  let allowConsent = true;

  const json = (body: unknown, status = 200) => Response.json(body, { status });
  const fail = (status: number, reason: string) =>
    json(
      { error: { message: `Fake: ${reason}`, errors: [{ reason }] } },
      status,
    );

  function consent(url: URL) {
    const query = url.searchParams;
    const back = new URL(query.get("redirect_uri")!);
    back.searchParams.set("state", query.get("state")!);
    if (allowConsent && query.get("scope") === calendarScope) {
      const code = randomUUID();
      codes.set(code, query.get("code_challenge")!);
      back.searchParams.set("code", code);
    } else {
      back.searchParams.set("error", "access_denied");
    }
    return Response.redirect(back.href, 302);
  }

  async function token(request: Request) {
    const form = new URLSearchParams(await request.text());
    let refreshToken = form.get("refresh_token") ?? "";
    if (form.get("grant_type") === "authorization_code") {
      const challenge = codes.get(form.get("code") ?? "");
      const verifier = new Bun.CryptoHasher("sha256")
        .update(form.get("code_verifier") ?? "")
        .digest("base64url");
      if (challenge !== verifier) return json({ error: "invalid_grant" }, 400);
      codes.delete(form.get("code")!);
      refreshToken = randomUUID();
      refreshTokens.add(refreshToken);
    } else if (!refreshTokens.has(refreshToken)) {
      return json({ error: "invalid_grant" }, 400);
    }
    const accessToken = randomUUID();
    accessTokens.set(accessToken, refreshToken);
    return json({
      access_token: accessToken,
      scope: calendarScope,
      ...(form.get("grant_type") === "authorization_code"
        ? { refresh_token: refreshToken }
        : {}),
    });
  }

  function change(method: string, path: string[], body: unknown): Response {
    const [, calendarId, , eventId] = path;
    if (!calendarId) {
      const id = `${randomUUID()}@group.calendar.google.com`;
      const { summary, timeZone } = body as {
        summary: string;
        timeZone: string;
      };
      calendars.set(id, { summary, timeZone, events: new Map() });
      return json({ id });
    }
    const calendar = calendars.get(calendarId);
    if (!calendar) return fail(404, "notFound");
    if (path.length === 2) return json({ id: calendarId });

    const { events } = calendar;
    const event = body as StoredEvent;
    if (method === "POST") {
      if (!/^[0-9a-v]{5,1024}$/.test(event.id)) return fail(400, "invalid");
      if (events.has(event.id)) return fail(409, "duplicate");
      events.set(event.id, event);
      return json(event);
    }
    const current = events.get(eventId!);
    if (!current) return fail(404, "notFound");
    if (method === "DELETE") {
      if (current.status === "cancelled") return fail(410, "deleted");
      current.status = "cancelled";
      return new Response(null, { status: 204 });
    }
    events.set(eventId!, event);
    return json(event);
  }

  const server = Bun.serve({
    port,
    hostname: "127.0.0.1",
    async fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/consent") return consent(url);
      if (url.pathname === "/token") return token(request);
      if (url.pathname === "/revoke") {
        const form = new URLSearchParams(await request.text());
        refreshTokens.delete(form.get("token") ?? "");
        return json({});
      }
      const path = url.pathname
        .replace("/calendar/v3/", "")
        .split("/")
        .map(decodeURIComponent);
      requests.push(`${request.method} ${path[2] ?? path[0]}`);
      const accessToken = request.headers.get("authorization")?.slice(7) ?? "";
      if (!refreshTokens.has(accessTokens.get(accessToken) ?? ""))
        return fail(401, "authError");

      const failure = failures.shift();
      if (failure && !failure.afterChange)
        return fail(failure.status, failure.reason);
      const text = await request.text();
      const response = change(
        request.method,
        path,
        text ? JSON.parse(text) : undefined,
      );
      return failure ? fail(failure.status, failure.reason) : response;
    },
  });

  return {
    url: `http://127.0.0.1:${server.port}`,
    calendars,
    requests,
    /** Visible events as "date time summary", in order of their start. */
    agenda: () =>
      [...calendars.values()]
        .flatMap((calendar) => [...calendar.events.values()])
        .filter((event) => event.status !== "cancelled")
        .map((event) => `${event.start.dateTime} ${event.summary}`)
        .sort(),
    failNext: (...next: Failure[]) => failures.push(...next),
    denyConsent: () => (allowConsent = false),
    /** What a user does at myaccount.google.com, or the seven-day limit. */
    takeAccessBack: () => refreshTokens.clear(),
    accessCount: () => refreshTokens.size,
    stop: () => server.stop(true),
  };
}
