import { useCallback, useEffect, useRef, type RefObject } from "react";
import { AlarmClock, Hourglass, X as XIcon } from "lucide-react";
import { useDebouncedPersistedDraft } from "@/hooks/useDebouncedPersistedDraft";
import { formatTaskLength, taskLengthChoices } from "@/lib/taskLength";
import { cn } from "@/lib/utils";
import { useItemDetailsEditRequest } from "./ItemDetailsStore.ts";
import { DetailRow } from "./shared.tsx";

const fieldClassName =
  "-mr-1 min-h-6 cursor-pointer rounded bg-transparent px-1 text-right transition-colors hover:bg-task-panel-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-accent";

/** Planned time and expected length of a task or a repeating task. */
export function TimeDetailRows({
  itemId,
  time,
  length,
  onTimeChange,
  onLengthChange,
}: {
  itemId: string;
  /** "HH:mm", null for no time, or undefined when the task has no date. */
  time: string | null | undefined;
  length: number | null;
  onTimeChange: (time: string | null) => void | Promise<void>;
  onLengthChange: (minutes: number | null) => void;
}) {
  const timeRef = useRef<HTMLInputElement>(null);
  const lengthRef = useRef<HTMLSelectElement>(null);
  const isRequested = useItemDetailsEditRequest(
    ({ request }) => request?.itemId === itemId && request.field === "time",
  );

  useEffect(() => {
    if (!isRequested) return;
    // A task without a date has no time field, so its length comes first.
    (timeRef.current ?? lengthRef.current)?.focus();
    useItemDetailsEditRequest.getState().clearRequest();
  }, [isRequested]);

  return (
    <>
      {time !== undefined && (
        <DetailRow icon={<AlarmClock />} label="Time">
          <TimeField ref={timeRef} time={time} onChange={onTimeChange} />
        </DetailRow>
      )}
      <DetailRow icon={<Hourglass />} label="Length">
        <select
          ref={lengthRef}
          aria-label="Length"
          value={length ?? ""}
          onChange={(event) =>
            onLengthChange(
              event.target.value === "" ? null : Number(event.target.value),
            )
          }
          className={cn(
            fieldClassName,
            "[text-align-last:right]",
            length === null ? "text-content-tinted" : "text-content",
          )}
        >
          <option value="" className="bg-panel text-content">
            Not set
          </option>
          {(length === null || taskLengthChoices.includes(length)
            ? taskLengthChoices
            : [...taskLengthChoices, length].sort((a, b) => a - b)
          ).map((minutes) => (
            <option
              key={minutes}
              value={minutes}
              className="bg-panel text-content"
            >
              {formatTaskLength(minutes)}
            </option>
          ))}
        </select>
      </DetailRow>
    </>
  );
}

/**
 * The browser's time field reports every typed digit and is empty while half
 * filled. The draft saves after a short pause, so typing "14:30" is one change,
 * and a half-filled field never clears the saved time.
 */
function TimeField({
  ref,
  time,
  onChange,
}: {
  ref: RefObject<HTMLInputElement | null>;
  time: string | null;
  onChange: (time: string | null) => void | Promise<void>;
}) {
  const { draft, setDraft, flush } = useDebouncedPersistedDraft({
    value: time ?? "",
    delay: 600,
    persist: useCallback(
      (value: string) => onChange(value === "" ? null : value),
      [onChange],
    ),
  });

  // Uncontrolled: React would refill a field that the user is still typing in.
  useEffect(() => {
    const input = ref.current;
    if (input && input !== document.activeElement) input.value = draft;
  }, [draft, ref]);

  return (
    // The number keys fill the field here and must not color the task.
    <span data-disable-task-shortcuts className="flex items-center gap-x-1">
      <input
        ref={ref}
        type="time"
        aria-label="Time"
        defaultValue={draft}
        onChange={(event) => {
          const { value, validity } = event.currentTarget;
          if (!validity.badInput) setDraft(value);
        }}
        onBlur={(event) => {
          event.currentTarget.value = draft;
          flush();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") flush();
        }}
        className={cn(
          fieldClassName,
          "tabular-nums [color-scheme:dark]",
          draft === "" ? "text-content-tinted" : "text-content",
        )}
      />
      {draft !== "" && (
        <button
          type="button"
          title="Remove time"
          aria-label="Remove time"
          onClick={() => {
            if (ref.current) ref.current.value = "";
            setDraft("");
          }}
          className="-mr-1 cursor-pointer rounded p-0.5 text-content-tinted transition-colors hover:bg-task-panel-hover hover:text-content"
        >
          <XIcon className="size-3" />
        </button>
      )}
    </span>
  );
}
