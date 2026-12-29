import { createHash, randomBytes } from "node:crypto";
import { asyncDispatch, selectAsync, type DB } from "@will-be-done/hyperdb";
import { TRPCError } from "@trpc/server";
import { decryptSecret, encryptSecret } from "../../calendars/secrets";
import { spaceDBConfig } from "../../db/configs";
import { getHyperDB } from "../../db/db";
import {
  DatabaseAccessDeniedError,
  ensureDatabaseAccessOrCreate,
} from "../../services/databaseAccess";
import { hashSecret } from "../actions";
import { resolveGoogleAppUrl } from "../config";
import {
  createGoogleCalendarClient,
  GoogleCalendarError,
  type CalendarCalls,
} from "./client";
import type { GoogleCalendarConfig } from "./config";
import {
  findEventChanges,
  firstDateToFollow,
  timedTasks,
  type GoogleEvent,
} from "./events";
import {
  allCalendarLinks,
  calendarLinkById,
  forgetSentEvents,
  linkIdOf,
  saveCalendarFlow,
  saveCalendarLink,
  saveSentEvent,
  sentEventsOfLink,
  takeCalendarFlow,
  updateCalendarLink,
} from "./store";
import type { GoogleCalendarLink } from "./tables";

const calendarName = "Will Be Done";
const minute = 60_000;
const maxRetryDelay = 15 * minute;
const flowLifetime = 10 * minute;
const callbackPath = "/api/auth/google/calendar/callback";

const randomSecret = () => randomBytes(32).toString("base64url");
const statusOf = (error: unknown) =>
  error instanceof GoogleCalendarError ? error.status : undefined;

/** Sends an event, whatever an earlier, interrupted run already did. */
async function sendEvent(
  calls: CalendarCalls,
  calendarId: string,
  event: GoogleEvent,
  isNew: boolean,
) {
  const insert = () => calls.insertEvent(calendarId, event);
  const update = () => calls.updateEvent(calendarId, event);
  try {
    await (isNew ? insert() : update());
  } catch (error) {
    const status = statusOf(error);
    // The id exists: the first answer got lost, or the event was deleted.
    if (isNew && status === 409) await update();
    else if (!isNew && (status === 404 || status === 410)) await insert();
    else throw error;
  }
}

async function removeEvent(
  calls: CalendarCalls,
  calendarId: string,
  eventId: string,
) {
  try {
    await calls.deleteEvent(calendarId, eventId);
  } catch (error) {
    const status = statusOf(error);
    if (status !== 404 && status !== 410) throw error;
  }
}

export function createGoogleCalendarService(
  mainDB: DB,
  config: GoogleCalendarConfig,
  { now = Date.now }: { now?: () => number } = {},
) {
  const client = createGoogleCalendarClient(config.google, config.testUrl);
  const running = new Map<string, Promise<void>>();

  const findLink = (id: string) =>
    selectAsync(mainDB, { selector: calendarLinkById, args: { id } });
  const patchLink = (id: string, patch: Partial<GoogleCalendarLink>) =>
    asyncDispatch(mainDB, updateCalendarLink({ id, patch }));
  const sentEvents = (linkId: string) =>
    selectAsync(mainDB, { selector: sentEventsOfLink, args: { linkId } });

  async function readChanges(link: GoogleCalendarLink) {
    const { db } = await getHyperDB(spaceDBConfig(link.spaceId));
    const fromDate = firstDateToFollow(now(), link.timeZone);
    return findEventChanges({
      tasks: await selectAsync(db, {
        selector: timedTasks,
        args: { fromDate, now: now() },
      }),
      sent: await sentEvents(link.id),
      fromDate,
      spaceId: link.spaceId,
      timeZone: link.timeZone,
    });
  }

  async function openCalls(sealedToken: string) {
    let refreshToken: string;
    try {
      refreshToken = decryptSecret(sealedToken, config.encryptionKey);
    } catch {
      // The server's key changed.
      throw new GoogleCalendarError("Unreadable token", 401);
    }
    return client.withToken(await client.refresh(refreshToken));
  }

  async function sendChanges(link: GoogleCalendarLink, sealedToken: string) {
    const { send, remove, forget } = await readChanges(link);
    if (forget.length > 0) {
      await asyncDispatch(
        mainDB,
        forgetSentEvents({ ids: forget.map((row) => row.id) }),
      );
    }
    if (link.calendarId && send.length + remove.length === 0) return;

    const calls = await openCalls(sealedToken);
    let calendarId = link.calendarId;
    if (!calendarId) {
      calendarId = await calls.createCalendar(calendarName, link.timeZone);
      await patchLink(link.id, { calendarId });
    }

    let refused: string | undefined;
    for (const { event, date, isNew } of send) {
      const row = {
        id: `${link.id}:${event.id}`,
        linkId: link.id,
        eventId: event.id,
        date,
      };
      // Invalidate the previous payload before the request. If the reply is
      // lost, even an undo to the previous time needs a new request.
      await asyncDispatch(
        mainDB,
        saveSentEvent({
          event: { ...row, sent: isNew ? "inserting" : "updating" },
        }),
      );
      try {
        await sendEvent(calls, calendarId, event, isNew);
      } catch (error) {
        // One event that Google does not accept must not stop the others.
        if (statusOf(error) !== 400) throw error;
        refused = event.summary;
        continue;
      }
      // Saved one by one, so a stopped run continues where it ended.
      await asyncDispatch(
        mainDB,
        saveSentEvent({
          event: {
            ...row,
            sent: JSON.stringify(event),
          },
        }),
      );
    }
    for (const row of remove) {
      await asyncDispatch(
        mainDB,
        saveSentEvent({ event: { ...row, sent: "deleting" } }),
      );
      await removeEvent(calls, calendarId, row.eventId);
      await asyncDispatch(mainDB, forgetSentEvents({ ids: [row.id] }));
    }
    if (refused !== undefined)
      throw new GoogleCalendarError(`Google did not accept "${refused}"`);
  }

  async function runSync(id: string) {
    const link = await findLink(id);
    if (!link?.refreshToken || link.needsReconnect) return;
    try {
      await ensureDatabaseAccessOrCreate(
        { dbId: link.spaceId, dbType: "space", userId: link.userId },
        mainDB,
      );
      await sendChanges(link, link.refreshToken);
      await patchLink(id, {
        lastError: null,
        lastSyncedAt: now(),
        failures: 0,
        nextSyncAt: 0,
      });
    } catch (error) {
      if (error instanceof DatabaseAccessDeniedError) {
        await patchLink(id, { refreshToken: null });
        return;
      }
      if (!(error instanceof GoogleCalendarError)) throw error;
      const calendarDeleted = error.status === 404;
      await patchLink(id, {
        lastError: calendarDeleted
          ? "The calendar was deleted in Google."
          : error.message,
        needsReconnect: error.accessLost || calendarDeleted,
        failures: link.failures + 1,
        nextSyncAt:
          now() + Math.min(minute * 2 ** link.failures, maxRetryDelay),
      });
    }
  }

  /** Runs once at a time for each link. */
  function sync(id: string): Promise<void> {
    const current = running.get(id);
    if (current) return current;
    const run = runSync(id).finally(() => running.delete(id));
    running.set(id, run);
    return run;
  }

  return {
    sync,

    async syncDue() {
      const links = await selectAsync(mainDB, {
        selector: allCalendarLinks,
        args: {},
      });
      for (const link of links) {
        if (link.nextSyncAt > now()) continue;
        try {
          await sync(link.id);
        } catch (error) {
          console.error("[Google Calendar] Sync failed", error);
        }
      }
    },

    async status(spaceId: string, userId: string) {
      const link = await findLink(linkIdOf(spaceId, userId));
      return {
        state: !link?.refreshToken
          ? ("off" as const)
          : link.needsReconnect
            ? ("reconnect" as const)
            : ("on" as const),
        lastError: link?.lastError ?? null,
        lastSyncedAt: link?.lastSyncedAt ?? null,
      };
    },

    /** Returns the consent page and the secret for the browser's cookie. */
    async begin(input: {
      userId: string;
      spaceId: string;
      timeZone: string;
      origin?: string;
    }) {
      let appUrl: string;
      try {
        appUrl = resolveGoogleAppUrl(config.google, input.origin);
      } catch {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Open the app at ${config.google.appUrl} to connect Google Calendar.`,
        });
      }
      const id = randomSecret();
      const cookie = randomSecret();
      const pkceVerifier = randomSecret();
      await asyncDispatch(
        mainDB,
        saveCalendarFlow({
          flow: {
            id,
            cookieHash: hashSecret(cookie),
            pkceVerifier,
            appUrl,
            userId: input.userId,
            spaceId: input.spaceId,
            timeZone: input.timeZone,
            expiresAt: now() + flowLifetime,
          },
          now: now(),
        }),
      );
      return {
        id,
        cookie,
        appUrl,
        url: client.consentUrl({
          redirectUri: `${appUrl}${callbackPath}`,
          state: id,
          codeChallenge: createHash("sha256")
            .update(pkceVerifier)
            .digest("base64url"),
        }),
      };
    },

    /** Returns the page of the app to go back to. */
    async finish(input: { state: string; cookie: string; code?: string }) {
      const flow = await asyncDispatch(
        mainDB,
        takeCalendarFlow({
          id: input.state,
          cookieHash: hashSecret(input.cookie),
          now: now(),
        }),
      );
      if (!flow) throw new GoogleCalendarError("The connection expired");
      const returnUrl = `${flow.appUrl}/spaces/${encodeURIComponent(flow.spaceId)}`;
      // The user said no on Google's page.
      if (!input.code) return returnUrl;

      const { accessToken, refreshToken } = await client.exchangeCode({
        code: input.code,
        redirectUri: `${flow.appUrl}${callbackPath}`,
        pkceVerifier: flow.pkceVerifier,
      });
      const id = linkIdOf(flow.spaceId, flow.userId);
      let calendarId = (await findLink(id))?.calendarId ?? null;
      // Another Google account, or a calendar deleted by hand: start again.
      if (
        calendarId &&
        !(await client.withToken(accessToken).calendarExists(calendarId))
      ) {
        calendarId = null;
        const rows = await sentEvents(id);
        await asyncDispatch(
          mainDB,
          forgetSentEvents({ ids: rows.map((row) => row.id) }),
        );
      }
      await asyncDispatch(
        mainDB,
        saveCalendarLink({
          link: {
            id,
            userId: flow.userId,
            spaceId: flow.spaceId,
            refreshToken: encryptSecret(refreshToken, config.encryptionKey),
            calendarId,
            timeZone: flow.timeZone,
            needsReconnect: false,
            lastError: null,
            lastSyncedAt: null,
            failures: 0,
            nextSyncAt: 0,
          },
        }),
      );
      // The first run can take long. The status shows its result.
      void sync(id).catch((error: unknown) =>
        console.error("[Google Calendar] First sync failed", error),
      );
      return returnUrl;
    },

    /** Gives the access back. The calendar stays in Google. */
    async disconnect(spaceId: string, userId: string) {
      const link = await findLink(linkIdOf(spaceId, userId));
      if (!link?.refreshToken) return;
      await patchLink(link.id, {
        refreshToken: null,
        needsReconnect: false,
        lastError: null,
      });
      try {
        await client.revoke(
          decryptSecret(link.refreshToken, config.encryptionKey),
        );
      } catch {
        // Already taken back, or Google is not reachable. The token is gone
        // here in both cases.
      }
    },
  };
}

export type GoogleCalendarService = ReturnType<
  typeof createGoogleCalendarService
>;
