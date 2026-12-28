import { format, isSameYear } from "date-fns";
import { getDMY, parseDMY, type QuickEntry } from "@will-be-done/slices/space";
import { formatTaskLength } from "@/lib/taskLength";

const formatDay = (date: string, today: Date) => {
  const day = parseDMY(date);
  const label = format(
    day,
    isSameYear(day, today) ? "EEE, MMM d" : "EEE, MMM d, yyyy",
  );
  return date === getDMY(today) ? `Today, ${label}` : label;
};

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
  const parts = [
    entry.date && formatDay(entry.date, today),
    entry.time,
    entry.durationMinutes && formatTaskLength(entry.durationMinutes),
  ].filter(Boolean);

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 pl-[38px] pr-3 text-xs text-content-tinted tabular-nums">
      <div
        role="status"
        aria-label="Quick entry"
        className="flex min-w-0 max-w-full"
      >
        <span className="truncate">{entry.title}</span>
        <span className="shrink-0 whitespace-pre"> · {parts.join(" · ")}</span>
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
