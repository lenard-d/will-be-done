import { defineTable, v, type ExtractSchema } from "@will-be-done/hyperdb";

// All three tables live in the main DB and are never synced to clients: they
// hold credentials and what Google already knows.

/** One user's Google calendar for one space. */
export const googleCalendarLinksTable = defineTable("google_calendar_links", {
  id: v.string(),
  userId: v.string(),
  spaceId: v.string(),
  // Encrypted. Null while the connection is off.
  refreshToken: v.union(v.string(), v.null()),
  // Kept while the connection is off, so that turning it on again does not
  // create a second calendar.
  calendarId: v.union(v.string(), v.null()),
  // IANA name. Task times have no zone of their own.
  timeZone: v.string(),
  // The user must connect again: access was taken back or has expired.
  needsReconnect: v.boolean(),
  lastError: v.union(v.string(), v.null()),
  lastSyncedAt: v.union(v.number(), v.null()),
  failures: v.number(),
  nextSyncAt: v.number(),
})
  .index("byIds", ["id"])
  .index("bySpaceId", ["spaceId", "id"]);

export type GoogleCalendarLink = ExtractSchema<typeof googleCalendarLinksTable>;

/** An event as it was last sent. */
export const googleCalendarEventsTable = defineTable("google_calendar_events", {
  // `${linkId}:${eventId}`
  id: v.string(),
  linkId: v.string(),
  eventId: v.string(),
  date: v.string(),
  // JSON GoogleEvent, or "inserting", "updating" or "deleting" while unconfirmed.
  sent: v.string(),
}).index("byLinkId", ["linkId", "id"]);

export type SentEvent = ExtractSchema<typeof googleCalendarEventsTable>;

/** A consent page that is open in the browser. */
export const googleCalendarFlowsTable = defineTable("google_calendar_flows", {
  id: v.string(),
  cookieHash: v.string(),
  pkceVerifier: v.string(),
  appUrl: v.string(),
  userId: v.string(),
  spaceId: v.string(),
  timeZone: v.string(),
  expiresAt: v.number(),
}).index("byExpiresAt", ["expiresAt", "id"]);

export type GoogleCalendarFlow = ExtractSchema<typeof googleCalendarFlowsTable>;

export const googleCalendarTables = [
  googleCalendarLinksTable,
  googleCalendarEventsTable,
  googleCalendarFlowsTable,
];
