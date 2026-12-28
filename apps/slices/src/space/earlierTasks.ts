import {
  selectFrom,
  upsert,
  v,
  type SelectorGenerator,
} from "@will-be-done/hyperdb";
import { addDays } from "date-fns";
import { generateJitteredKeyBetween } from "fractional-indexing-jittered";
import { action, selector } from "../builders";
import {
  dailyEntriesByDailyListId,
  dailyEntriesByTaskIds,
  datedEntriesByDates,
} from "./dailyEntries";
import { createDailyListIfNotPresent } from "./dailyLists";
import {
  projectSectionItemsForDisplay,
  type ItemForDisplay,
} from "./projectSectionItems";
import {
  dailyEntriesTable,
  dailyListsTable,
  scheduledTodoTasksTable,
  type DailyEntry,
  type ScheduledTodoTask,
  type Task,
} from "./tables";
import { tasksByIds } from "./tasks";
import { parseDMY } from "./utils";

export type EarlierOpenTasks = {
  /** Newest day first, in list order within a day. */
  tasks: ItemForDisplay[];
  /** Open copies of a repeating task that a newer copy has replaced. */
  replacedRepeats: number;
};

/**
 * Open tasks planned on a day before `today` ("yyyy-MM-dd"). A missed repeating
 * task counts once: only its newest open copy is listed, and none when today
 * has its own copy. The read is bounded by the open tasks of past days.
 */
export const earlierOpenTasks = selector({
  name: "earlierOpenTasks",
  args: { today: v.string() },
  handler: function* earlierOpenTasks({
    today,
  }): SelectorGenerator<EarlierOpenTasks> {
    // The index holds each day's midnight in the time zone it was written in.
    // After a journey it can be off by hours, so read one day more and decide
    // by the stored date.
    const scheduled = (yield* selectFrom(
      scheduledTodoTasksTable,
      "byScheduledAtId",
    )
      .where((q) => q.lt("scheduledAt", addDays(parseDMY(today), 1).getTime()))
      .order("desc")) as ScheduledTodoTask[];
    if (scheduled.length === 0) return { tasks: [], replacedRepeats: 0 };

    const taskIds = scheduled.map((row) => row.id);
    const taskById = new Map(
      (yield* tasksByIds({ ids: taskIds })).map((task) => [task.id, task]),
    );
    const entryByTaskId = new Map(
      (yield* dailyEntriesByTaskIds({ taskIds })).map((entry) => [
        entry.taskId,
        entry,
      ]),
    );
    const dailyListIds = [
      ...new Set([...entryByTaskId.values()].map((entry) => entry.dailyListId)),
    ];
    const dailyLists =
      dailyListIds.length === 0
        ? []
        : yield* selectFrom(dailyListsTable, "byId").where((q) =>
            dailyListIds.map((id) => q.eq("id", id)),
          );
    const dateByListId = new Map(
      dailyLists.map((list) => [list.id, list.date]),
    );
    const todayEntries = yield* datedEntriesByDates({ dates: [today] });
    const seenTemplates = new Set(
      todayEntries.flatMap(({ task }) => task.templateId ?? []),
    );

    const rows: { task: Task; entry: DailyEntry; date: string }[] = [];
    let replacedRepeats = 0;
    for (const { id } of scheduled) {
      const task = taskById.get(id);
      const entry = entryByTaskId.get(id);
      const date = entry && dateByListId.get(entry.dailyListId);
      if (!task || !entry || !date || date >= today) continue;
      if (task.templateId) {
        if (seenTemplates.has(task.templateId)) {
          replacedRepeats += 1;
          continue;
        }
        seenTemplates.add(task.templateId);
      }
      rows.push({ task, entry, date });
    }
    rows.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (a.entry.orderToken < b.entry.orderToken ? -1 : 1),
    );

    const tasks = yield* projectSectionItemsForDisplay({
      items: rows.map(({ task }) => task),
      listItems: rows.map(({ entry }) => entry),
    });
    return { tasks, replacedRepeats };
  },
});

/** Plan open tasks at the end of a day, in the given order, as one change. */
export const moveOpenTasksToDay = action({
  name: "moveOpenTasksToDay",
  args: { taskIds: v.array(v.string()), date: v.string() },
  handler: function* moveOpenTasksToDay({ taskIds, date }) {
    const taskById = new Map(
      (yield* tasksByIds({ ids: taskIds })).map((task) => [task.id, task]),
    );
    const entryByTaskId = new Map(
      (yield* dailyEntriesByTaskIds({ taskIds })).map((entry) => [
        entry.taskId,
        entry,
      ]),
    );
    // Another device may have finished, deleted or unscheduled a task in the
    // meantime. That decision stays.
    const openEntries = taskIds.flatMap((id) =>
      taskById.get(id)?.state === "todo" ? (entryByTaskId.get(id) ?? []) : [],
    );
    if (openEntries.length === 0) return;

    const dailyList = yield* createDailyListIfNotPresent({ date });
    const dayEntries = yield* dailyEntriesByDailyListId({
      dailyListId: dailyList.id,
    });
    let orderToken = dayEntries.at(-1)?.orderToken ?? null;
    const moved = openEntries.map((entry) => {
      orderToken = generateJitteredKeyBetween(orderToken, null);
      return { ...entry, dailyListId: dailyList.id, orderToken };
    });
    // One write: day counts are recounted after each write, so one write per
    // task takes seconds for a long list.
    yield* upsert(dailyEntriesTable, moved);
  },
});
