// The web app type-checks this file too, without the types of Bun.
/// <reference lib="esnext.temporal" />
import { createHash } from "node:crypto";
import { selectFrom, v } from "@will-be-done/hyperdb";
import { richTextMarkdownToPlainText } from "@will-be-done/slices/common";
import {
  dailyEntriesByDailyListIds,
  dailyListsTable,
  taskTemplateUpcomingOccurrences,
  tasksTable,
} from "@will-be-done/slices/space";
import { selector } from "../../builders";
import type { SentEvent } from "./tables";

const dayMs = 24 * 60 * 60 * 1000;
/** Older events stay in Google as they are. */
const pastDays = 30;
/** How far ahead repeating tasks appear before their copies exist. */
const repeatDays = 60;
const defaultLengthMinutes = 30;

export type TimedTask = {
  id: string;
  title: string;
  /** "yyyy-MM-dd" */
  date: string;
  /** "HH:mm" */
  time: string;
  durationMinutes?: number | null;
  done: boolean;
};

export type GoogleEvent = {
  id: string;
  status: "confirmed";
  summary: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
};

export const firstDateToFollow = (now: number, timeZone: string) =>
  Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(timeZone)
    .toPlainDate()
    .subtract({ days: pastDays })
    .toString();

/** Every task with a day and a time, from `fromDate` on. */
export const timedTasks = selector({
  name: "googleCalendarTimedTasks",
  args: { fromDate: v.string(), now: v.number() },
  handler: function* googleCalendarTimedTasks({ fromDate, now }) {
    const lists = yield* selectFrom(dailyListsTable, "byDateOrdered").where(
      (q) => q.gte("date", fromDate),
    );
    const dates = new Map(lists.map((list) => [list.id, list.date]));
    const entries = (yield* dailyEntriesByDailyListIds({
      dailyListIds: lists.map((list) => list.id),
    })).filter((entry) => entry.time != null);
    const tasks =
      entries.length === 0
        ? []
        : yield* selectFrom(tasksTable, "byId").where((q) =>
            entries.map((entry) => q.eq("id", entry.taskId)),
          );
    const taskById = new Map(tasks.map((task) => [task.id, task]));

    const result: TimedTask[] = [];
    for (const { taskId, dailyListId, time } of entries) {
      const task = taskById.get(taskId);
      const date = dates.get(dailyListId);
      if (!task || !date || !time) continue;
      const { id, title, durationMinutes, state } = task;
      result.push({
        id,
        title,
        date,
        time,
        durationMinutes,
        done: state === "done",
      });
    }

    // The later copy of a repeating task gets the id used here, so it takes
    // over the event.
    const upcoming = yield* taskTemplateUpcomingOccurrences({
      fromDate: now - dayMs,
      toDate: now + repeatDays * dayMs,
    });
    for (const { id, template, date, time } of upcoming) {
      if (!time) continue;
      const { title, durationMinutes } = template;
      result.push({ id, title, date, time, durationMinutes, done: false });
    }
    return result;
  },
});

/**
 * The same task always gets the same id. A repeated request then hits the
 * existing event instead of adding a second one. Google allows 0-9 and a-v.
 */
export const eventIdOf = (spaceId: string, taskId: string) =>
  createHash("sha256")
    .update(`${spaceId}:${taskId}`)
    .digest("hex")
    .slice(0, 40);

/** 14:00 stays 14:00 on both sides of a change to summer time. */
export function toGoogleEvent(
  task: TimedTask,
  { spaceId, timeZone }: { spaceId: string; timeZone: string },
): GoogleEvent {
  const start = Temporal.PlainDateTime.from(
    `${task.date}T${task.time}`,
  ).toZonedDateTime(timeZone);
  const end = start.add({
    minutes: task.durationMinutes ?? defaultLengthMinutes,
  });
  const at = (time: Temporal.ZonedDateTime) => ({
    dateTime: time.toString({
      timeZoneName: "never",
      smallestUnit: "second",
    }),
    timeZone,
  });
  const title =
    richTextMarkdownToPlainText(task.title, "title").trim() || "Untitled task";
  return {
    id: eventIdOf(spaceId, task.id),
    status: "confirmed",
    summary: task.done ? `✓ ${title}` : title,
    start: at(start),
    end: at(end),
  };
}

export type EventChanges = {
  send: { event: GoogleEvent; date: string; isNew: boolean }[];
  remove: SentEvent[];
  /** Too old to follow. They stay in Google. */
  forget: SentEvent[];
};

export function findEventChanges({
  tasks,
  sent,
  fromDate,
  ...target
}: {
  tasks: TimedTask[];
  sent: SentEvent[];
  fromDate: string;
  spaceId: string;
  timeZone: string;
}): EventChanges {
  const sentById = new Map(sent.map((row) => [row.eventId, row]));
  const wanted = new Set<string>();
  const send: EventChanges["send"] = [];
  for (const task of tasks) {
    const event = toGoogleEvent(task, target);
    wanted.add(event.id);
    const known = sentById.get(event.id);
    if (known?.sent === JSON.stringify(event)) continue;
    send.push({
      event,
      date: task.date,
      isNew: !known || known.sent === "inserting",
    });
  }
  const rest = sent.filter((row) => !wanted.has(row.eventId));
  return {
    send,
    remove: rest.filter((row) => row.date >= fromDate),
    forget: rest.filter((row) => row.date < fromDate),
  };
}
