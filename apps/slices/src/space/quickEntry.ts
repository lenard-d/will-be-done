import { v } from "@will-be-done/hyperdb";
import { action } from "../builders";
import {
  dailyEntryByTaskId,
  scheduleTask,
  setDailyEntryTime,
} from "./dailyEntries";
import { dailyListById } from "./dailyLists";
import { updateTask } from "./tasks";

// One action, so one undo step brings back the text as the user typed it.
export const applyQuickEntry = action({
  name: "applyQuickEntry",
  args: {
    taskId: v.string(),
    title: v.string(),
    date: v.optional(v.string()),
    // Belongs to a day, so it needs a date.
    time: v.optional(v.string()),
    durationMinutes: v.optional(v.number()),
  },
  handler: function* applyQuickEntry({
    taskId,
    title,
    date,
    time,
    durationMinutes,
  }) {
    if (time !== undefined && date === undefined) {
      throw new Error("A time needs a date");
    }
    yield* updateTask({
      id: taskId,
      task: {
        title,
        ...(durationMinutes === undefined ? {} : { durationMinutes }),
      },
    });
    if (date === undefined) return;

    const entry = yield* dailyEntryByTaskId({ taskId });
    const currentList =
      entry && (yield* dailyListById({ id: entry.dailyListId }));
    if (currentList?.date !== date) {
      yield* scheduleTask({ taskId, date, position: "append", time });
    } else if (time !== undefined) {
      // On the same day the task keeps its place in the list.
      yield* setDailyEntryTime({ taskId, time });
    }
  },
});
