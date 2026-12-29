import {
  afterEach,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from "bun:test";
import {
  DB,
  execSync,
  selectSync,
  SubscribableDB,
  syncDispatch,
} from "@will-be-done/hyperdb";
import { BptreeInmemDriver } from "@will-be-done/hyperdb/drivers/inmemory";
import {
  createInboxIfNotExists,
  createTaskInSection,
  createTaskTemplate,
  deleteTasks,
  generateTasksFromTemplates,
  inboxProjectSectionId,
  registeredSpaceSyncableTables,
  scheduleTask,
  setDailyEntryTime,
  toggleTaskState,
  updateTask,
} from "@will-be-done/slices/space";
import { dbIdTrait } from "@will-be-done/slices/traits";
import { createAppRouter } from "../../appRouter";
import * as databases from "../../db/db";
import { createServer } from "../../server";
import { sharingTables } from "../../sharing/tables";
import { getDbByIdOrCreate } from "../../slices/dbSlice";
import { dbsTable, tokensTable, usersTable } from "../../slices/tables";
import { parseGoogleCalendarConfig } from "./config";
import { eventIdOf, toGoogleEvent } from "./events";
import { startFakeGoogle } from "./fakeGoogle";
import { createGoogleCalendarService } from "./service";
import {
  calendarLinkById,
  deleteCalendarLinks,
  linkIdOf,
  sentEventsOfLink,
} from "./store";
import { googleCalendarTables } from "./tables";

const userId = "user-1";
const spaceId = "a0000000-0000-4000-8000-000000000001";
const linkId = linkIdOf(spaceId, userId);
const timeZone = "Europe/Berlin";
const appUrl = "http://127.0.0.1:5174";
const start = Date.parse("2027-03-25T09:00:00Z");
const minute = 60_000;

let google: ReturnType<typeof startFakeGoogle>;
let mainDB: DB;
let db: SubscribableDB;
let service: ReturnType<typeof createGoogleCalendarService>;
let clock: number;

const env = () => ({
  WBD_GOOGLE_CALENDAR: "true" as const,
  WBD_GOOGLE_CALENDAR_TEST_URL: google.url,
  WBD_CALENDAR_ENCRYPTION_KEY: "k".repeat(32),
  WBD_GOOGLE_CLIENT_ID: "test-client",
  WBD_GOOGLE_CLIENT_SECRET: "test-secret",
  WBD_GOOGLE_PUBLIC_APP_URL: appUrl,
});

beforeEach(() => {
  clock = start;
  google = startFakeGoogle();
  mainDB = new DB(new BptreeInmemDriver());
  execSync(
    mainDB.loadTables([
      usersTable,
      tokensTable,
      dbsTable,
      ...sharingTables,
      ...googleCalendarTables,
    ]),
  );
  syncDispatch(
    mainDB,
    getDbByIdOrCreate({ id: spaceId, type: "space", userId }),
  );
  db = new SubscribableDB(
    new DB(new BptreeInmemDriver(), { traits: [dbIdTrait("space", spaceId)] }),
  );
  execSync(db.loadTables(registeredSpaceSyncableTables));
  syncDispatch(db, createInboxIfNotExists({}));
  spyOn(databases, "getHyperDB").mockImplementation(
    async () =>
      ({ db }) as unknown as Awaited<ReturnType<typeof databases.getHyperDB>>,
  );
  service = createGoogleCalendarService(
    mainDB,
    parseGoogleCalendarConfig(env())!,
    { now: () => clock },
  );
});
afterEach(async () => {
  mock.restore();
  await google.stop();
});

/** Goes through the consent page like a browser. */
async function connect() {
  const flow = await service.begin({
    userId,
    spaceId,
    timeZone,
    origin: appUrl,
  });
  const consent = await fetch(flow.url, { redirect: "manual" });
  const back = new URL(consent.headers.get("location")!);
  const input = {
    state: back.searchParams.get("state")!,
    cookie: flow.cookie,
    code: back.searchParams.get("code") ?? undefined,
  };
  const returnUrl = await service.finish(input);
  await service.sync(linkId);
  return { returnUrl, input };
}
const sync = async () => {
  google.requests.length = 0;
  await service.syncDue();
};
const status = () => service.status(spaceId, userId);
const link = () =>
  selectSync(mainDB, { selector: calendarLinkById, args: { id: linkId } })!;

function addTask(
  title: string,
  date?: string,
  time?: string,
  durationMinutes?: number,
) {
  const projectSectionId = selectSync(db, {
    selector: inboxProjectSectionId,
    args: {},
  });
  const { id } = syncDispatch(
    db,
    createTaskInSection({
      projectSectionId,
      position: "append",
      taskAttrs: { title, ...(durationMinutes ? { durationMinutes } : {}) },
    }),
  );
  if (date)
    syncDispatch(
      db,
      scheduleTask({ taskId: id, date, position: "append", time }),
    );
  return id;
}

describe("google calendar", () => {
  test("sends only tasks with a day and a time to an own calendar", async () => {
    addTask("Sheet 9 \\_draft\\_", "2027-03-26", "14:00", 90);
    addTask("No time", "2027-03-26");
    addTask("No day");
    const { returnUrl } = await connect();

    expect(returnUrl).toBe(`${appUrl}/spaces/${spaceId}`);
    expect([...google.calendars.values()]).toMatchObject([
      { summary: "Will Be Done", timeZone },
    ]);
    const [calendar] = google.calendars.values();
    expect([...calendar.events.values()]).toMatchObject([
      {
        summary: "Sheet 9 _draft_",
        start: { dateTime: "2027-03-26T14:00:00+01:00", timeZone },
        end: { dateTime: "2027-03-26T15:30:00+01:00", timeZone },
      },
    ]);
    expect(await status()).toEqual({
      state: "on",
      lastError: null,
      lastSyncedAt: start,
    });
    // The refresh token is stored encrypted.
    expect(link().refreshToken).toStartWith("v1:");
  });

  test("follows changes, and calls Google only when something changed", async () => {
    const moved = addTask("Tutorial", "2027-03-26", "16:15");
    const deleted = addTask("Dentist", "2027-03-26", "08:00");
    const untimed = addTask("Laundry", "2027-03-26", "18:00");
    const done = addTask("Shopping", "2027-03-26", "19:00");
    await connect();
    await sync();
    expect(google.requests).toEqual([]);

    syncDispatch(db, updateTask({ id: moved, task: { title: "Tutorial 2" } }));
    syncDispatch(
      db,
      scheduleTask({ taskId: moved, date: "2027-03-29", position: "append" }),
    );
    syncDispatch(db, deleteTasks({ ids: [deleted] }));
    syncDispatch(db, setDailyEntryTime({ taskId: untimed, time: null }));
    syncDispatch(db, toggleTaskState({ taskId: done }));
    await sync();

    // The clocks change on 28 March. 16:15 stays 16:15.
    expect(google.agenda()).toEqual([
      "2027-03-26T19:00:00+01:00 ✓ Shopping",
      "2027-03-29T16:15:00+02:00 Tutorial 2",
    ]);
    expect(google.requests.sort()).toEqual([
      "DELETE events",
      "DELETE events",
      "PUT events",
      "PUT events",
    ]);

    // The time comes back, so the deleted event does too.
    syncDispatch(db, setDailyEntryTime({ taskId: untimed, time: "18:30" }));
    await sync();
    expect(google.agenda()).toContain("2027-03-26T18:30:00+01:00 Laundry");
  });

  test("a lost answer or a broken connection adds no second event", async () => {
    await connect();
    addTask("Tutorial", "2027-03-26", "16:15");
    google.failNext({ status: 503, reason: "backendError", afterChange: true });
    await sync();
    expect(await status()).toMatchObject({
      state: "on",
      lastError: "Google answered with 503",
    });

    // It waits before it tries again.
    await sync();
    expect(google.requests).toEqual([]);
    clock += minute;
    await sync();
    expect(google.agenda()).toHaveLength(1);
    expect(await status()).toMatchObject({ lastError: null });

    addTask("Dentist", "2027-03-27", "08:00");
    google.failNext({ status: 403, reason: "rateLimitExceeded" });
    await sync();
    expect(google.agenda()).toHaveLength(1);
    clock += minute;
    await sync();
    expect(google.agenda()).toHaveLength(2);
    expect(google.calendars.size).toBe(1);
  });

  test("continues where it stopped, and one refused event stops no other", async () => {
    await connect();
    for (const time of ["08:00", "09:00", "10:00"])
      addTask(`At ${time}`, "2027-03-26", time);
    google.failNext({ status: 400, reason: "invalid" });
    await sync();
    expect(google.agenda()).toHaveLength(2);
    expect((await status()).lastError).toContain("did not accept");
    clock += minute;
    await sync();
    expect(google.requests).toEqual(["POST events"]);
    expect(google.agenda()).toHaveLength(3);
  });

  test("asks to connect again when access is gone, and keeps the calendar", async () => {
    addTask("Tutorial", "2027-03-26", "16:15");
    await connect();
    google.takeAccessBack();
    addTask("Dentist", "2027-03-27", "08:00");
    await sync();
    expect((await status()).state).toBe("reconnect");
    clock += 60 * minute;
    await sync();
    expect(google.requests).toEqual([]);

    await connect();
    expect((await status()).state).toBe("on");
    expect(google.calendars.size).toBe(1);
    expect(google.agenda()).toHaveLength(2);
  });

  test("a calendar deleted in Google comes back only after a new connection", async () => {
    addTask("Tutorial", "2027-03-26", "16:15");
    await connect();
    google.calendars.clear();
    addTask("Dentist", "2027-03-27", "08:00");
    await sync();
    expect(await status()).toMatchObject({
      state: "reconnect",
      lastError: "The calendar was deleted in Google.",
    });
    expect(google.calendars.size).toBe(0);
    await connect();
    expect(google.agenda()).toHaveLength(2);
  });

  test("turning it off gives the access back and stops", async () => {
    addTask("Tutorial", "2027-03-26", "16:15");
    await connect();
    await service.disconnect(spaceId, userId);
    expect(google.accessCount()).toBe(0);
    expect(await status()).toMatchObject({ state: "off", lastError: null });
    addTask("Dentist", "2027-03-27", "08:00");
    await sync();
    expect(google.requests).toEqual([]);
    expect(google.agenda()).toHaveLength(1);

    syncDispatch(mainDB, deleteCalendarLinks({ spaceId }));
    expect(link()).toBeUndefined();
    expect(
      selectSync(mainDB, { selector: sentEventsOfLink, args: { linkId } }),
    ).toEqual([]);
  });

  test("a repeating task keeps its event when its copy is created", async () => {
    clock = Date.now();
    const today = new Date(clock);
    const projectSectionId = selectSync(db, {
      selector: inboxProjectSectionId,
      args: {},
    });
    syncDispatch(
      db,
      createTaskTemplate({
        now: clock,
        template: {
          title: "Stand-up",
          projectSectionId,
          orderToken: "a0",
          repeatRule: "FREQ=DAILY",
          repeatRuleDtStart: clock,
          time: "09:00",
          durationMinutes: 15,
        },
      }),
    );
    await connect();
    const before = google.agenda();
    expect(before.length).toBeGreaterThan(50);

    today.setDate(today.getDate() + 3);
    syncDispatch(db, generateTasksFromTemplates({ toDate: today.getTime() }));
    await sync();
    expect(google.requests).toEqual([]);
    expect(google.agenda()).toEqual(before);
  });

  test("old events stay in Google", async () => {
    const task = addTask("Tutorial", "2027-03-26", "16:15");
    await connect();
    clock += 40 * 24 * 60 * minute;
    syncDispatch(db, deleteTasks({ ids: [task] }));
    await sync();
    expect(google.requests).toEqual([]);
    expect(google.agenda()).toHaveLength(1);
  });
});

describe("times", () => {
  const event = (date: string, time: string, durationMinutes?: number) => {
    const { start, end } = toGoogleEvent(
      { id: "t", title: "", date, time, durationMinutes, done: false },
      { spaceId, timeZone },
    );
    return [start.dateTime, end.dateTime];
  };
  test("lengths are real minutes across a change of summer time", () => {
    expect(event("2027-03-28", "01:30", 60)).toEqual([
      "2027-03-28T01:30:00+01:00",
      "2027-03-28T03:30:00+02:00",
    ]);
    // 02:30 does not exist on this day.
    expect(event("2027-03-28", "02:30")[0]).toBe("2027-03-28T03:30:00+02:00");
    expect(event("2027-10-31", "02:30")[0]).toBe("2027-10-31T02:30:00+02:00");
    expect(event("2027-05-03", "23:45")[1]).toBe("2027-05-04T00:15:00+02:00");
  });
  test("ids follow Google's rules", () => {
    expect(eventIdOf(spaceId, "any task id")).toMatch(/^[0-9a-v]{40}$/);
  });
});

describe("connecting", () => {
  test("is off by default and needs its settings", () => {
    expect(
      parseGoogleCalendarConfig({ ...env(), WBD_GOOGLE_CALENDAR: "false" }),
    ).toBeUndefined();
    expect(() =>
      parseGoogleCalendarConfig({
        ...env(),
        WBD_CALENDAR_ENCRYPTION_KEY: undefined,
      }),
    ).toThrow("WBD_CALENDAR_ENCRYPTION_KEY");
    expect(() =>
      parseGoogleCalendarConfig({
        ...env(),
        WBD_GOOGLE_CALENDAR_TEST_URL: "https://example.com",
      }),
    ).toThrow("on this machine");
  });

  test("a refusal changes nothing, and each answer works once", async () => {
    const { input } = await connect();
    let error: unknown;
    await service.finish(input).catch((cause: unknown) => (error = cause));
    expect(error).toBeInstanceOf(Error);

    await service.disconnect(spaceId, userId);
    google.denyConsent();
    await connect();
    expect((await status()).state).toBe("off");
  });

  test("only the browser that started can finish", async () => {
    const appRouter = createAppRouter({
      mainDB,
      captchaConfig: null,
      googleCalendar: service,
    });
    let cookie = "";
    const caller = appRouter.createCaller({
      user: { id: userId, email: "ada@example.com" } as never,
      origin: appUrl,
      setCookie: (value) => (cookie = value.split(";")[0]),
    });
    const { url } = await caller.googleCalendar.connect({ spaceId, timeZone });
    const consent = await fetch(url, { redirect: "manual" });
    const back = new URL(consent.headers.get("location")!);
    const server = createServer({
      appRouter,
      mainDB,
      googleCalendar: service,
      logger: false,
      serveFrontend: false,
      rateLimit: { enabled: false, backend: "memory" },
    });
    try {
      const path = back.pathname + back.search;
      expect((await server.inject({ url: path })).statusCode).toBe(400);
      const finished = await server.inject({ url: path, headers: { cookie } });
      expect(finished.statusCode).toBe(302);
      expect(finished.headers.location).toBe(`${appUrl}/spaces/${spaceId}`);
      await service.sync(linkId);
      expect(await caller.googleCalendar.status({ spaceId })).toMatchObject({
        state: "on",
      });
    } finally {
      await server.close();
    }

    const off = createAppRouter({ mainDB, captchaConfig: null }).createCaller({
      user: { id: userId, email: "ada@example.com" } as never,
    });
    expect(await off.googleCalendar.status({ spaceId })).toBeNull();
  });
});

test("removes an event if the insert reply was lost and the task deleted", async () => {
  await connect();
  const id = addTask("Büro", "2027-03-26", "16:15");
  google.failNext({ status: 503, reason: "backendError", afterChange: true });
  await sync();
  expect(google.agenda()).toHaveLength(1);
  syncDispatch(db, deleteTasks({ ids: [id] }));
  clock += minute;
  await sync();
  expect(google.agenda()).toHaveLength(0);
});

test("forgets a refused new event when its task is deleted", async () => {
  await connect();
  const id = addTask("Büro", "2027-03-26", "16:15");
  google.failNext({ status: 400, reason: "invalid" });
  await sync();
  expect((await status())?.lastError).toContain("Büro");
  syncDispatch(db, deleteTasks({ ids: [id] }));
  clock += minute;
  await sync();
  expect(await status()).toMatchObject({ state: "on", lastError: null });
  expect(google.agenda()).toHaveLength(0);
});

test("keeps provider details out of browser status", async () => {
  await connect();
  addTask("Büro", "2027-03-26", "16:15");
  google.failNext({ status: 503, reason: "review-marker" });
  await sync();
  expect(JSON.stringify(await status())).not.toContain("review-marker");
});

test.each(["edit", "remove"])(
  "reconciles a lost %s reply after undo",
  async (change) => {
    const taskId = addTask("Büro", "2027-03-26", "16:15");
    await connect();
    const original = google.agenda();
    syncDispatch(
      db,
      setDailyEntryTime({ taskId, time: change === "remove" ? null : "17:15" }),
    );
    google.failNext({ status: 503, reason: "backendError", afterChange: true });
    await sync();
    expect(google.agenda()).not.toEqual(original);
    syncDispatch(db, setDailyEntryTime({ taskId, time: "16:15" }));
    clock += minute;
    await sync();
    expect(google.agenda()).toEqual(original);
  },
);
