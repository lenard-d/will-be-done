import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link } from "@tanstack/react-router";
import { differenceInCalendarDays, format } from "date-fns";
import { ChevronRight } from "lucide-react";
import {
  useAsyncDispatch,
  useAsyncSelector,
  useDB,
} from "@will-be-done/hyperdb/react";
import {
  appHandleDrop,
  earlierOpenTasks,
  type ItemForDisplay,
  moveOpenTasksToDay,
  parseDMY,
  STASH_ID,
  stashType,
  toggleTaskState,
} from "@will-be-done/slices/space";
import { Route } from "@/routes/spaces.$spaceId.tsx";
import { titleText } from "@/lib/plainTitle";
import { cn } from "@/lib/utils";
import { replayHistory, subscribeToUndo, undoRevision } from "@/store/undo";

const collapsedRowCount = 7;

const actionClassName =
  "flex h-11 cursor-pointer items-center rounded-md px-2.5 text-[13px] text-content-tinted outline-none transition-colors duration-75 hover:bg-surface-elevated hover:text-content focus-visible:ring-2 focus-visible:ring-accent sm:h-7 sm:px-2";

const dayLabel = (date: Date, today: Date) => {
  if (differenceInCalendarDays(today, date) === 1) return "Yesterday";
  return format(
    date,
    date.getFullYear() === today.getFullYear() ? "EEE, MMM d" : "MMM d, yyyy",
  );
};

/** The last change made here, offered for undo until another change follows. */
const useUndoOffer = () => {
  const db = useDB();
  const [offer, setOffer] = useState<{ label: string; revision?: number }>();
  const revision = useSyncExternalStore(
    useCallback((listener) => subscribeToUndo(db, listener), [db]),
    () => undoRevision(db),
  );
  return {
    label: offer?.revision === revision ? offer?.label : undefined,
    revision: () => undoRevision(db),
    show: (label: string) => setOffer({ label, revision: undoRevision(db) }),
    undo: () => {
      setOffer(undefined);
      void replayHistory(db, "undo");
    },
  };
};

/**
 * Open tasks left on earlier days, shown above today's list. One quiet line
 * until opened, so yesterday's rest does not become today's plan by itself.
 */
export function EarlierTasks({ today }: { today: string }) {
  const { spaceId } = Route.useParams();
  const dispatch = useAsyncDispatch();
  const listId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const focusRowAfterChange = useRef<number>(undefined);
  const undoOffer = useUndoOffer();
  const { data } = useAsyncSelector({
    selector: earlierOpenTasks,
    args: { today },
  });
  const tasks = data?.tasks ?? [];
  const replacedRepeats = data?.replacedRepeats ?? 0;

  // The pressed row is gone after its task moved; continue with the next one.
  useEffect(() => {
    const row = focusRowAfterChange.current;
    if (row === undefined) return;
    focusRowAfterChange.current = undefined;
    const buttons = sectionRef.current?.querySelectorAll<HTMLElement>(
      "[data-earlier-task-today]",
    );
    const next =
      buttons?.[Math.min(row, buttons.length - 1)] ??
      sectionRef.current?.querySelector<HTMLElement>("[data-earlier-undo]");
    next?.focus();
  }, [data]);

  if (tasks.length === 0 && !undoOffer.label) return null;

  const run = async (
    label: string,
    row: number,
    change: () => Promise<unknown>,
  ) => {
    focusRowAfterChange.current = row;
    const before = undoOffer.revision();
    await change();
    // No step was recorded when another device was faster; "Undo" would then
    // take back an older change.
    if (undoOffer.revision() !== before) undoOffer.show(label);
  };

  const moveToToday = (moved: ItemForDisplay[], row: number) =>
    void run(
      moved.length === 1 ? "Moved to today" : `Moved ${moved.length} to today`,
      row,
      () =>
        dispatch(
          moveOpenTasksToDay({
            taskIds: moved.map(({ item }) => item.id),
            date: today,
          }),
        ),
    );

  const visibleTasks = showsAll ? tasks : tasks.slice(0, collapsedRowCount);
  const hiddenCount = tasks.length - visibleTasks.length;

  return (
    <section
      ref={sectionRef}
      aria-label="Earlier days"
      // Keys pressed here must not act on the task card selected below.
      data-disable-task-shortcuts
      // The next task moves under the pointer, or gets the focus, after each
      // action. A double click or a held key must not act on that task too.
      onClickCapture={(event) => {
        if (event.detail > 1) event.stopPropagation();
      }}
      onKeyDown={(event) => {
        if (event.repeat && (event.key === "Enter" || event.key === " "))
          event.preventDefault();
      }}
      className="mx-1 mb-1"
    >
      <div className="flex flex-wrap items-center gap-x-1">
        {tasks.length > 0 && (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={listId}
            onClick={() => setIsOpen(!isOpen)}
            className="flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md px-2 text-left text-[13px] text-content-tinted-2 outline-none transition-colors duration-75 hover:text-content focus-visible:ring-2 focus-visible:ring-accent sm:h-9"
          >
            <ChevronRight
              className={cn("size-4 shrink-0", isOpen && "rotate-90")}
              aria-hidden
            />
            <span className="truncate tabular-nums">
              {tasks.length} open from earlier days
            </span>
          </button>
        )}
        {undoOffer.label && (
          <div className="ml-auto flex items-center gap-1 pl-2 text-[13px] text-content-secondary">
            <span role="status">{undoOffer.label}</span>
            <button
              type="button"
              data-earlier-undo
              onClick={undoOffer.undo}
              className={cn(actionClassName, "text-accent-text")}
            >
              Undo
            </button>
          </div>
        )}
      </div>

      {isOpen && tasks.length > 0 && (
        <div id={listId} className="pb-3">
          <ul>
            {visibleTasks.map((task, row) => (
              <EarlierTaskRow
                key={task.item.id}
                task={task}
                today={today}
                spaceId={spaceId}
                onDone={() =>
                  void run("Marked as done", row, () =>
                    dispatch(toggleTaskState({ taskId: task.item.id })),
                  )
                }
                onStash={() =>
                  void run("Moved to stash", row, () =>
                    dispatch(
                      appHandleDrop({
                        id: STASH_ID,
                        modelType: stashType,
                        dropId: task.listItem.id,
                        dropModelType: task.listItem.type,
                        edge: "top",
                      }),
                    ),
                  )
                }
                onToday={() => moveToToday([task], row)}
              />
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-1 pl-[26px]">
            {replacedRepeats > 0 && (
              <p className="px-2 py-1 text-[12px] text-content-tinted-2">
                Not listed: {replacedRepeats} older{" "}
                {replacedRepeats === 1 ? "copy" : "copies"} of repeating tasks
              </p>
            )}
            <div className="ml-auto flex">
              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowsAll(true)}
                  className={actionClassName}
                >
                  Show {hiddenCount} more
                </button>
              )}
              {tasks.length > 1 && (
                <button
                  type="button"
                  onClick={() => moveToToday(tasks, 0)}
                  className={actionClassName}
                >
                  Move all {tasks.length} to today
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

const EarlierTaskRow = ({
  task: { item, project, dailyList },
  today,
  spaceId,
  onDone,
  onStash,
  onToday,
}: {
  task: ItemForDisplay;
  today: string;
  spaceId: string;
  onDone: () => void;
  onStash: () => void;
  onToday: () => void;
}) => {
  const titleId = useId();
  return (
    <li
      aria-labelledby={titleId}
      className="group/earlier flex flex-wrap items-center gap-x-2 rounded-md py-1 pr-2 pl-[34px] hover:bg-surface-elevated"
    >
      <div className="min-w-0 flex-1 basis-32">
        <p
          id={titleId}
          className="text-sm leading-5 [overflow-wrap:anywhere] text-content"
        >
          {titleText(item.title) || "Untitled"}
        </p>
        <p className="flex min-w-0 gap-1.5 text-[12px] leading-5 text-content-tinted-2">
          {dailyList && (
            <Link
              to="/spaces/$spaceId/dates/$date"
              params={{ spaceId, date: dailyList.date }}
              className="shrink-0 rounded outline-none hover:text-content hover:underline focus-visible:ring-2 focus-visible:ring-accent"
            >
              {dayLabel(parseDMY(dailyList.date), parseDMY(today))}
            </Link>
          )}
          <span className="truncate">
            {project.icon || "🟡"} {project.title}
          </span>
        </p>
      </div>
      {/* Transparent and not hidden, so that Tab still reaches the buttons.
          Touch screens have no hover and always show them. */}
      <div className="-mr-2 ml-auto flex shrink-0 group-focus-within/earlier:opacity-100 group-hover/earlier:opacity-100 [@media(hover:hover)]:not-group-hover/earlier:not-group-focus-within/earlier:opacity-0">
        <button
          type="button"
          aria-describedby={titleId}
          onClick={onDone}
          className={actionClassName}
        >
          Done
        </button>
        <button
          type="button"
          aria-describedby={titleId}
          onClick={onStash}
          className={actionClassName}
        >
          Stash
        </button>
        <button
          type="button"
          data-earlier-task-today
          aria-describedby={titleId}
          onClick={onToday}
          className={actionClassName}
        >
          Today
        </button>
      </div>
    </li>
  );
};
