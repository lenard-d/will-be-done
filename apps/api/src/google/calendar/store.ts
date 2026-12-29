import { deleteRows, selectFrom, upsert, v } from "@will-be-done/hyperdb";
import { action, selector } from "../../builders";
import {
  googleCalendarEventsTable,
  googleCalendarFlowsTable,
  googleCalendarLinksTable,
} from "./tables";

export const linkIdOf = (spaceId: string, userId: string) =>
  `${spaceId}:${userId}`;

// One row per connected user and space, so a self-hosted server has a handful.
export const allCalendarLinks = selector({
  name: "allGoogleCalendarLinks",
  args: {},
  handler: function* allGoogleCalendarLinks() {
    return yield* selectFrom(googleCalendarLinksTable, "byIds");
  },
});

export const calendarLinkById = selector({
  name: "googleCalendarLinkById",
  args: { id: v.string() },
  handler: function* googleCalendarLinkById({ id }) {
    return yield* selectFrom(googleCalendarLinksTable, "byId")
      .where((q) => q.eq("id", id))
      .first();
  },
});

export const saveCalendarLink = action({
  name: "saveGoogleCalendarLink",
  args: { link: googleCalendarLinksTable.v() },
  handler: function* saveGoogleCalendarLink({ link }) {
    yield* upsert(googleCalendarLinksTable, [link]);
  },
});

// Merges onto the current row, so a sync that ends after the user turned the
// connection off does not turn it on again.
export const updateCalendarLink = action({
  name: "updateGoogleCalendarLink",
  args: { id: v.string(), patch: v.partial(googleCalendarLinksTable.v()) },
  handler: function* updateGoogleCalendarLink({ id, patch }) {
    const current = yield* calendarLinkById({ id });
    if (!current) return;
    yield* upsert(googleCalendarLinksTable, [{ ...current, ...patch, id }]);
  },
});

export const sentEventsOfLink = selector({
  name: "googleSentEventsOfLink",
  args: { linkId: v.string() },
  handler: function* googleSentEventsOfLink({ linkId }) {
    return yield* selectFrom(googleCalendarEventsTable, "byLinkId").where((q) =>
      q.eq("linkId", linkId),
    );
  },
});

export const saveSentEvent = action({
  name: "saveGoogleSentEvent",
  args: { event: googleCalendarEventsTable.v() },
  handler: function* saveGoogleSentEvent({ event }) {
    yield* upsert(googleCalendarEventsTable, [event]);
  },
});

export const forgetSentEvents = action({
  name: "forgetGoogleSentEvents",
  args: { ids: v.array(v.string()) },
  handler: function* forgetGoogleSentEvents({ ids }) {
    if (ids.length > 0) yield* deleteRows(googleCalendarEventsTable, ids);
  },
});

/** For a deleted space, or for one member who leaves it. */
export const deleteCalendarLinks = action({
  name: "deleteGoogleCalendarLinks",
  args: { spaceId: v.string(), userId: v.optional(v.string()) },
  handler: function* deleteGoogleCalendarLinks({ spaceId, userId }) {
    const links = (yield* selectFrom(
      googleCalendarLinksTable,
      "bySpaceId",
    ).where((q) => q.eq("spaceId", spaceId))).filter(
      (link) => userId === undefined || link.userId === userId,
    );
    for (const { id } of links) {
      const sent = yield* sentEventsOfLink({ linkId: id });
      yield* forgetSentEvents({ ids: sent.map((event) => event.id) });
      yield* deleteRows(googleCalendarLinksTable, [id]);
    }
  },
});

export const saveCalendarFlow = action({
  name: "saveGoogleCalendarFlow",
  args: { flow: googleCalendarFlowsTable.v(), now: v.number() },
  handler: function* saveGoogleCalendarFlow({ flow, now }) {
    const expired = yield* selectFrom(
      googleCalendarFlowsTable,
      "byExpiresAt",
    ).where((q) => q.lt("expiresAt", now));
    if (expired.length > 0) {
      yield* deleteRows(
        googleCalendarFlowsTable,
        expired.map((row) => row.id),
      );
    }
    yield* upsert(googleCalendarFlowsTable, [flow]);
  },
});

/** Returns the flow once. A second callback with the same state gets nothing. */
export const takeCalendarFlow = action({
  name: "takeGoogleCalendarFlow",
  args: { id: v.string(), cookieHash: v.string(), now: v.number() },
  handler: function* takeGoogleCalendarFlow({ id, cookieHash, now }) {
    const flow = yield* selectFrom(googleCalendarFlowsTable, "byId")
      .where((q) => q.eq("id", id))
      .first();
    if (!flow || flow.cookieHash !== cookieHash) return undefined;
    yield* deleteRows(googleCalendarFlowsTable, [id]);
    return flow.expiresAt > now ? flow : undefined;
  },
});
