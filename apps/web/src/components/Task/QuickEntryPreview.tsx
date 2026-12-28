import { format, isSameYear } from "date-fns";
import { CalendarIcon, Clock, Hourglass } from "lucide-react";
import { getDMY, parseDMY } from "@will-be-done/slices/space";
import { formatTaskLength } from "@/lib/taskLength";
import type { QuickEntry } from "@/lib/quickEntry";

const formatDay = (date: string, today: Date) => {
  const day = parseDMY(date);
  const label = format(
    day,
    isSameYear(day, today) ? "EEE, MMM d" : "EEE, MMM d, yyyy",
  );
  return date === getDMY(today) ? `Today, ${label}` : label;
};

const partClassName = "flex shrink-0 items-center gap-1 text-content";

/** Shows what Enter will save, before anything changes. */
export function QuickEntryPreview({
  entry,
  today,
  onKeepAsText,
}: {
  entry: QuickEntry;
  today: Date;
  onKeepAsText: () => void;
}) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[38px] pr-3 text-xs text-content-tinted tabular-nums">
      <div
        role="status"
        aria-label="Quick entry"
        className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"
      >
        <span className="max-w-full truncate">{entry.title}</span>
        {entry.date !== undefined && (
          <span className={partClassName}>
            <CalendarIcon className="size-3" aria-hidden />
            {formatDay(entry.date, today)}
          </span>
        )}
        {entry.time !== undefined && (
          <span className={partClassName}>
            <Clock className="size-3" aria-hidden />
            {entry.time}
          </span>
        )}
        {entry.durationMinutes !== undefined && (
          <span className={partClassName}>
            <Hourglass className="size-3" aria-hidden />
            {formatTaskLength(entry.durationMinutes)}
          </span>
        )}
      </div>
      <button
        type="button"
        // The title field must keep the focus, or the edit would end.
        onPointerDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.stopPropagation();
          onKeepAsText();
        }}
        className="-mr-1 ml-auto cursor-pointer rounded px-1 py-0.5 hover:text-content max-md:py-2"
      >
        Keep as text <kbd className="max-md:hidden">Esc</kbd>
      </button>
    </div>
  );
}
