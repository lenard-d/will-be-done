import { useCallback, useMemo, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Repeat2,
  Trash2,
} from "lucide-react";
import {
  activeHabits,
  activeRoutines,
  allHabitCompletions,
  archiveRoutine,
  createHabit,
  createRoutine,
  deleteRoutines,
  habitType,
  moveRoutine,
  routineType,
  UNASSIGNED_ROUTINE_ID,
  updateRoutine,
} from "@will-be-done/slices/space";
import {
  useAsyncDispatch,
  useAsyncSelector,
} from "@will-be-done/hyperdb/react";
import {
  ColumnTitle,
  TasksColumn,
  TasksColumnAction,
  TasksColumnGrid,
} from "@/components/TasksGrid/TasksGrid";
import { PageHeader } from "@/components/Layout/PageHeader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AddLeftIcon,
  AddRightIcon,
  MoveLeftIcon,
  MoveRightIcon,
  PencilIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { promptDialog } from "@/components/ui/prompt-dialog-service";
import type { DndModelData } from "@/lib/dnd/models";
import { buildFocusKey, useFocusStore } from "@/store/focusSlice";
import { HabitCard } from "./HabitCard";
import { buildRoutineColumns, type RoutineColumn } from "./habitLayout";
import { getRoutineMoveTarget } from "./habitInteractions";
import { buildHabitStats } from "./habitStats";

const canDropHabit = (data: DndModelData) => data.modelType === habitType;

const RoutineActionsMenu = ({
  column,
  canMoveLeft,
  canMoveRight,
  onAddHabit,
  onAddRoutine,
  onMove,
  onEdit,
  onArchive,
  onDelete,
}: {
  column: RoutineColumn;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  onAddHabit: () => void;
  onAddRoutine: (edge: "top" | "bottom") => void;
  onMove: (direction: "left" | "right") => void;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        className="flex size-11 sm:size-7 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content lg:hidden"
        title={`${column.title} actions`}
        aria-label={`${column.title} actions`}
      >
        <MoreHorizontal className="size-4" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="min-w-52">
      <DropdownMenuItem onSelect={onAddHabit}>
        <Plus /> Add habit
      </DropdownMenuItem>
      {column.routine && (
        <>
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => onAddRoutine("top")}>
              <ArrowLeft /> Add routine left
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAddRoutine("bottom")}>
              <ArrowRight /> Add routine right
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canMoveLeft}
              onSelect={() => onMove("left")}
            >
              <ArrowLeft /> Move routine left
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canMoveRight}
              onSelect={() => onMove("right")}
            >
              <ArrowRight /> Move routine right
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Edit routine
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onArchive}>
            <Archive /> Archive routine
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 /> Delete routine
          </DropdownMenuItem>
        </>
      )}
      {!column.routine && (
        <DropdownMenuItem onSelect={() => onAddRoutine("top")}>
          <Plus /> Add routine
        </DropdownMenuItem>
      )}
    </DropdownMenuContent>
  </DropdownMenu>
);

const RoutineColumnView = ({
  column,
  columns,
  routineIds,
}: {
  column: RoutineColumn;
  columns: RoutineColumn[];
  routineIds: string[];
}) => {
  const dispatch = useAsyncDispatch();
  const [isHidden, setIsHidden] = useState(false);
  const routineIndex = column.routine
    ? routineIds.indexOf(column.routine.id)
    : -1;

  const addHabit = useCallback(() => {
    void (async () => {
      const habit = await dispatch(
        createHabit({
          habit: {
            title: "New habit",
            routineId: column.routine?.id ?? null,
          },
        }),
      );
      setIsHidden(false);
      useFocusStore.getState().editByKey(buildFocusKey(habit.id, habitType));
    })();
  }, [column.routine?.id, dispatch]);

  const addRoutine = useCallback(
    (edge: "top" | "bottom") => {
      void (async () => {
        const title = await promptDialog("Routine name");
        if (!title?.trim()) return;
        const routine = await dispatch(createRoutine({ routine: { title } }));
        if (column.routine) {
          await dispatch(
            moveRoutine({
              id: routine.id,
              targetId: column.routine.id,
              edge,
            }),
          );
        }
      })();
    },
    [column.routine, dispatch],
  );

  const move = useCallback(
    (direction: "left" | "right") => {
      if (!column.routine) return;
      const target = getRoutineMoveTarget(
        routineIds,
        column.routine.id,
        direction,
      );
      if (target) {
        void dispatch(moveRoutine({ id: column.routine.id, ...target }));
      }
    },
    [column.routine, dispatch, routineIds],
  );

  const edit = useCallback(() => {
    if (!column.routine) return;
    void (async () => {
      const title = await promptDialog("Routine name", column.routine!.title);
      if (!title?.trim()) return;
      await dispatch(
        updateRoutine({
          id: column.routine!.id,
          routine: { title },
        }),
      );
    })();
  }, [column.routine, dispatch]);

  const archive = useCallback(() => {
    if (
      !column.routine ||
      !window.confirm(`Archive "${column.routine.title}"?`)
    ) {
      return;
    }
    void dispatch(archiveRoutine({ id: column.routine.id }));
  }, [column.routine, dispatch]);

  const remove = useCallback(() => {
    if (
      !column.routine ||
      !window.confirm(
        `Permanently delete "${column.routine.title}"? Its habits move to "No routine".`,
      )
    ) {
      return;
    }
    void dispatch(deleteRoutines({ ids: [column.routine.id] }));
  }, [column.routine, dispatch]);

  const actionsMenu = (
    <RoutineActionsMenu
      column={column}
      canMoveLeft={routineIndex > 0}
      canMoveRight={routineIndex !== -1 && routineIndex < routineIds.length - 1}
      onAddHabit={addHabit}
      onAddRoutine={addRoutine}
      onMove={move}
      onEdit={edit}
      onArchive={archive}
      onDelete={remove}
    />
  );

  return (
    <TasksColumn
      isHidden={isHidden}
      onHideClick={() => setIsHidden((hidden) => !hidden)}
      columnModelId={column.routine?.id ?? UNASSIGNED_ROUTINE_ID}
      columnModelType={routineType}
      onAddClick={addHabit}
      addButtonLabel={`Add habit to ${column.title}`}
      canDrop={canDropHabit}
      header={<ColumnTitle>{column.title}</ColumnTitle>}
      actions={
        <>
          {actionsMenu}
          {column.routine && (
            <>
              <TasksColumnAction
                label="Add routine to the left"
                onClick={() => addRoutine("top")}
              >
                <AddLeftIcon />
              </TasksColumnAction>
              <TasksColumnAction
                label="Add routine to the right"
                onClick={() => addRoutine("bottom")}
              >
                <AddRightIcon />
              </TasksColumnAction>
              <TasksColumnAction
                label="Move routine left"
                disabled={routineIndex <= 0}
                onClick={() => move("left")}
              >
                <MoveLeftIcon />
              </TasksColumnAction>
              <TasksColumnAction
                label="Move routine right"
                disabled={
                  routineIndex === -1 || routineIndex >= routineIds.length - 1
                }
                onClick={() => move("right")}
              >
                <MoveRightIcon />
              </TasksColumnAction>
              <TasksColumnAction label="Archive routine" onClick={archive}>
                <Archive className="size-4" />
              </TasksColumnAction>
              <TasksColumnAction label="Delete routine" onClick={remove}>
                <TrashIcon />
              </TasksColumnAction>
              <TasksColumnAction label="Edit routine" onClick={edit}>
                <PencilIcon />
              </TasksColumnAction>
            </>
          )}
          {!column.routine && (
            <TasksColumnAction
              label="Add routine"
              onClick={() => addRoutine("top")}
            >
              <AddLeftIcon />
            </TasksColumnAction>
          )}
        </>
      }
    >
      <div className="flex w-full flex-col gap-4 py-4">
        {column.habits.map((habit) => (
          <HabitCard key={habit.id} habit={habit} columns={columns} />
        ))}
      </div>
    </TasksColumn>
  );
};

export const HabitsView = () => {
  const dispatch = useAsyncDispatch();
  const { data: habits = [] } = useAsyncSelector({
    selector: activeHabits,
    args: {},
  });
  const { data: routines = [] } = useAsyncSelector({
    selector: activeRoutines,
    args: {},
  });
  const { data: completions = [] } = useAsyncSelector({
    selector: allHabitCompletions,
    args: {},
  });
  const metrics = useMemo(
    () => buildHabitStats([], habits, completions).habits,
    [habits, completions],
  );
  const columns = useMemo(
    () => buildRoutineColumns(routines, metrics),
    [routines, metrics],
  );
  const routineIds = useMemo(
    () =>
      columns.flatMap((column) => (column.routine ? [column.routine.id] : [])),
    [columns],
  );

  const addRoutine = useCallback(() => {
    void (async () => {
      const title = await promptDialog("Routine name");
      if (!title?.trim()) return;
      await dispatch(createRoutine({ routine: { title } }));
    })();
  }, [dispatch]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <PageHeader
        title="Habits"
        actions={
          columns.length > 0 ? (
            <button
              type="button"
              onClick={addRoutine}
              className="flex h-11 sm:h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[13px] text-content-tinted hover:bg-surface-elevated hover:text-content"
            >
              <Plus className="size-3.5" aria-hidden />
              Add routine
            </button>
          ) : null
        }
      />

      <div className="flex-1 min-h-0 pt-2">
        {columns.length === 0 ? (
          <HabitsEmptyState onAddRoutine={addRoutine} />
        ) : (
          <TasksColumnGrid columnsCount={Math.max(columns.length, 1)}>
            {columns.map((column) => (
              <RoutineColumnView
                key={column.id}
                column={column}
                columns={columns}
                routineIds={routineIds}
              />
            ))}
          </TasksColumnGrid>
        )}
      </div>
    </div>
  );
};

/** First run: say what a habit and a routine are, and offer the first step. */
const HabitsEmptyState = ({ onAddRoutine }: { onAddRoutine: () => void }) => (
  <div className="mx-auto flex max-w-sm flex-col items-start gap-3 px-6 pt-16 sm:pt-24">
    <div className="flex size-9 items-center justify-center rounded-lg bg-surface-elevated text-content-tinted">
      <Repeat2 className="size-4" aria-hidden />
    </div>
    <h2 className="text-[16px] font-semibold text-content">
      Add your first routine
    </h2>
    <p className="text-[14px] leading-6 text-content-tinted">
      A routine groups habits you do together, for example Morning or Workout.
      Check off each habit once a day to build a streak.
    </p>
    <button
      type="button"
      onClick={onAddRoutine}
      className="mt-1 flex h-11 sm:h-8 cursor-pointer items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-accent-hover"
    >
      <Plus className="size-3.5" aria-hidden />
      Add routine
    </button>
  </div>
);
