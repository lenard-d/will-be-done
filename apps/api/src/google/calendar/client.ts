import { z } from "zod";
import type { GoogleConfig } from "../config";
import type { GoogleEvent } from "./events";

/** Lets the app see and change only calendars that it created itself. */
export const calendarScope =
  "https://www.googleapis.com/auth/calendar.app.created";

const timeoutMs = 15_000;

export class GoogleCalendarError extends Error {
  constructor(
    message: string,
    /** Absent when Google could not be reached. */
    readonly status?: number,
    readonly reason?: string,
  ) {
    super(message);
  }

  /** The user must give access again. */
  get accessLost() {
    return this.reason === "invalid_grant" || this.status === 401;
  }
}

const tokenResponse = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
});
const errorResponse = z.object({
  error: z.union([
    z.string(),
    z.object({
      message: z.string().optional(),
      errors: z.array(z.object({ reason: z.string().optional() })).optional(),
    }),
  ]),
});

const endpointsFor = (testUrl?: string) =>
  testUrl
    ? {
        consent: `${testUrl}/consent`,
        token: `${testUrl}/token`,
        revoke: `${testUrl}/revoke`,
        api: `${testUrl}/calendar/v3`,
      }
    : {
        consent: "https://accounts.google.com/o/oauth2/v2/auth",
        token: "https://oauth2.googleapis.com/token",
        revoke: "https://oauth2.googleapis.com/revoke",
        api: "https://www.googleapis.com/calendar/v3",
      };

async function request(url: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
    text = await response.text();
  } catch {
    throw new GoogleCalendarError("Google could not be reached");
  }
  let body: unknown;
  try {
    body = text === "" ? undefined : JSON.parse(text);
  } catch {
    body = undefined;
  }
  if (response.ok) return body;

  const error = errorResponse.safeParse(body).data?.error;
  const reason = typeof error === "string" ? error : error?.errors?.[0]?.reason;
  const message = typeof error === "string" ? error : error?.message;
  throw new GoogleCalendarError(
    message ?? `Google answered with ${response.status}`,
    response.status,
    reason,
  );
}

export function createGoogleCalendarClient(
  config: GoogleConfig,
  testUrl?: string,
) {
  const endpoints = endpointsFor(testUrl);
  const credentials = {
    client_id: config.clientId,
    client_secret: config.clientSecret,
  };
  const token = async (params: Record<string, string>) =>
    tokenResponse.parse(
      await request(endpoints.token, {
        method: "POST",
        body: new URLSearchParams({ ...credentials, ...params }),
      }),
    );

  return {
    consentUrl({
      redirectUri,
      state,
      codeChallenge,
    }: {
      redirectUri: string;
      state: string;
      codeChallenge: string;
    }) {
      const url = new URL(endpoints.consent);
      url.search = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: calendarScope,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        // Google gives a refresh token only for offline access, and after the
        // first time only when the user is asked again.
        access_type: "offline",
        prompt: "consent",
      }).toString();
      return url.href;
    },
    async exchangeCode(params: {
      code: string;
      redirectUri: string;
      pkceVerifier: string;
    }) {
      const tokens = await token({
        grant_type: "authorization_code",
        code: params.code,
        redirect_uri: params.redirectUri,
        code_verifier: params.pkceVerifier,
      });
      if (!tokens.refresh_token)
        throw new GoogleCalendarError("Google sent no refresh token");
      if (!tokens.scope?.split(" ").includes(calendarScope))
        throw new GoogleCalendarError("Calendar access was not allowed");
      return {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
      };
    },
    async refresh(refreshToken: string) {
      const tokens = await token({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      });
      return tokens.access_token;
    },
    async revoke(refreshToken: string) {
      await request(endpoints.revoke, {
        method: "POST",
        body: new URLSearchParams({ token: refreshToken }),
      });
    },
    /** Calendar calls with one access token. */
    withToken(accessToken: string) {
      const call = (method: string, path: string, body?: unknown) =>
        request(`${endpoints.api}/${path}`, {
          method,
          headers: {
            authorization: `Bearer ${accessToken}`,
            "content-type": "application/json",
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
      const eventsPath = (calendarId: string) =>
        `calendars/${encodeURIComponent(calendarId)}/events`;

      return {
        async calendarExists(calendarId: string) {
          try {
            await call("GET", `calendars/${encodeURIComponent(calendarId)}`);
            return true;
          } catch (error) {
            const status =
              error instanceof GoogleCalendarError ? error.status : undefined;
            if (status === 404 || status === 410) return false;
            throw error;
          }
        },
        async createCalendar(summary: string, timeZone: string) {
          const calendar = await call("POST", "calendars", {
            summary,
            timeZone,
          });
          return z.object({ id: z.string().min(1) }).parse(calendar).id;
        },
        insertEvent: (calendarId: string, event: GoogleEvent) =>
          call("POST", eventsPath(calendarId), event),
        updateEvent: (calendarId: string, event: GoogleEvent) =>
          call("PUT", `${eventsPath(calendarId)}/${event.id}`, event),
        deleteEvent: (calendarId: string, eventId: string) =>
          call("DELETE", `${eventsPath(calendarId)}/${eventId}`),
      };
    },
  };
}

export type GoogleCalendarClient = ReturnType<
  typeof createGoogleCalendarClient
>;
export type CalendarCalls = ReturnType<GoogleCalendarClient["withToken"]>;
