import { reorderDailyEntry } from "@will-be-done/slices/space";
import { isTaskSortMode } from "./taskSorting";

export function sortedTaskDrop({
  sourceId,
  sourceDailyListId,
  sourceFocusScope,
  target,
  edge,
}: {
  sourceId: string;
  sourceDailyListId?: unknown;
  sourceFocusScope?: unknown;
  target: Record<string | symbol, unknown>;
  edge: "top" | "bottom";
}) {
  if (
    typeof target.taskSortFocusScope === "string" &&
    target.taskSortFocusScope !== sourceFocusScope
  )
    return { handled: true };
  if (!isTaskSortMode(target.taskSortMode)) return { handled: false };
  if (target.taskSortMode === "manual")
    return { handled: target.blockManualTaskSort === true };
  // Calendar columns keep their explicit cross-day scheduling behavior.
  if (
    target.taskSortCalendar === true &&
    sourceDailyListId !== target.taskSortDailyListId
  )
    return { handled: false };
  // A day row's model is its DailyEntry, so it also names its task.
  const targetTaskId =
    typeof target.taskSortTaskId === "string"
      ? target.taskSortTaskId
      : target.modelId;
  if (
    target.taskSortMode !== "date" ||
    typeof target.taskSortDailyListId !== "string" ||
    sourceDailyListId !== target.taskSortDailyListId ||
    typeof targetTaskId !== "string"
  )
    return { handled: true };
  return {
    handled: true,
    action: reorderDailyEntry({
      taskId: sourceId,
      targetTaskId,
      edge,
    }),
  };
}
