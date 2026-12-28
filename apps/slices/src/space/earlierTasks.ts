import { selectFrom, v, type SelectorGenerator } from "@will-be-done/hyperdb";
import { action, selector } from "../builders";
import {
  datedEntriesByDates,
  dailyEntriesByTaskIds,
  scheduleTask,
} from "./dailyEntries";
import {
  projectSectionItemsForDisplay,
  type ItemForDisplay,
} from "./projectSectionItems";
import {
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
    const scheduled = (yield* selectFrom(
      scheduledTodoTasksTable,
      "byScheduledAtId",
    )
      .where((q) => q.lt("scheduledAt", parseDMY(today).getTime()))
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
    const todayEntries = yield* datedEntriesByDates({ dates: [today] });
    const seenTemplates = new Set(
      todayEntries.flatMap(({ task }) => task.templateId ?? []),
    );

    const rows: { task: Task; entry: DailyEntry; scheduledAt: number }[] = [];
    let replacedRepeats = 0;
    for (const { id, scheduledAt } of scheduled) {
      const task = taskById.get(id);
      const entry = entryByTaskId.get(id);
      if (!task || !entry) continue;
      if (task.templateId) {
        if (seenTemplates.has(task.templateId)) {
          replacedRepeats += 1;
          continue;
        }
        seenTemplates.add(task.templateId);
      }
      rows.push({ task, entry, scheduledAt });
    }
    rows.sort(
      (a, b) =>
        b.scheduledAt - a.scheduledAt ||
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
    for (const taskId of taskIds) {
      // Another device may have finished or deleted a task in the meantime.
      if (taskById.get(taskId)?.state !== "todo") continue;
      yield* scheduleTask({ taskId, date, position: "append" });
    }
  },
});
