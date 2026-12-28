import {
  isDailyEntry,
  isTask,
  type Item,
  type ListItem,
  isTaskTemplate,
} from "@will-be-done/slices/space";

/** "14:00" on a task card, nothing when no time is set. */
export function TaskTimeMeta({
  item,
  listItem,
}: {
  item: Item;
  listItem: ListItem;
}) {
  // A task's time belongs to its day, so only the day's own row shows it.
  const time =
    isTask(item) && isDailyEntry(listItem)
      ? listItem.time
      : isTaskTemplate(item)
        ? item.time
        : null;
  if (time == null) return null;

  return (
    <time
      data-testid="task-time"
      dateTime={time}
      className="shrink-0 tabular-nums"
    >
      {time}
    </time>
  );
}
