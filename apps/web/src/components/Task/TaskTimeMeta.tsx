import {
  isDailyEntry,
  isTask,
  type Item,
  type ListItem,
  isTaskTemplate,
} from "@will-be-done/slices/space";
import { formatTaskLength } from "@/lib/taskLength";

/** "14:00 · 1 h 30 min" on a task card; nothing when neither is set. */
export function TaskTimeMeta({
  item,
  listItem,
}: {
  item: Item;
  listItem: ListItem;
}) {
  if (!isTask(item) && !isTaskTemplate(item)) return null;

  // A task's time belongs to its day, so only the day's own row shows it.
  const time = isDailyEntry(listItem)
    ? listItem.time
    : isTaskTemplate(item)
      ? item.time
      : null;
  const length = item.durationMinutes;
  if (time == null && length == null) return null;

  return (
    <span
      data-testid="task-time"
      className="flex shrink-0 items-center gap-1 tabular-nums"
    >
      {time != null && (
        <time dateTime={time} className="font-medium text-content-tinted">
          {time}
        </time>
      )}
      {time != null && length != null && <span aria-hidden>·</span>}
      {length != null && <span>{formatTaskLength(length)}</span>}
    </span>
  );
}
