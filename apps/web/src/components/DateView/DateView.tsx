import { SortedTaskList } from "@/components/TaskSorting/SortedTaskList";
import { TaskSortControl } from "@/components/TaskSorting/TaskSortControl";
import { useTaskSorting } from "@/components/TaskSorting/useTaskSorting";
import { useEffect, useCallback, useMemo, useRef, useState } from "react";
import {
  addDays,
  differenceInCalendarDays,
  format,
  startOfDay,
  subDays,
} from "date-fns";
import { Plus } from "lucide-react";
import { useAsyncDispatch, useSelectAsync } from "@will-be-done/hyperdb/react";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import {
  createTaskInList,
  type DailyList,
  dailyListsByDates,
  dailyEntryChildrenForDisplay,
  dailyEntryByTaskId,
  doneDailyEntryChildrenForDisplay,
  dailyEntryType,
  inboxProjectId,
} from "@will-be-done/slices/space";

import {
  buildFocusKey,
  focusTaskTitleTextareaByKey,
  prepareTextInputFocus,
  useFocusStore,
} from "@/store/focusSlice.ts";
import { PreloadedTaskComp } from "@/components/Task/Task.tsx";
import { useCurrentDate } from "@/components/DaysBoard/hooks.tsx";
import { Route } from "@/routes/spaces.$spaceId.tsx";
import { PageHeader } from "@/components/Layout/PageHeader";
import { DayWorkload } from "./DayWorkload";
import { MobileDayHeader } from "./MobileDayHeader";
import { useIsMobile } from "@/hooks/use-mobile";
import { DateStepper } from "@/components/Layout/DateStepper";
import { DndModelData, isModelDNDData } from "@/lib/dnd/models";
import invariant from "tiny-invariant";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import { dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { autoScrollForElements } from "@atlaskit/pragmatic-drag-and-drop-auto-scroll/element";
import { Stash } from "@/components/Stash/Stash.tsx";
import { useStashDesktopOffset } from "@/components/Stash/useStashDesktopOffset.ts";

const SingleDayColumn = ({
  dailyList,
  onTaskAdd,
}: {
  dailyList: DailyList;
  onTaskAdd: (dailyList: DailyList) => void;
}) => {
  const { sortMode } = useTaskSorting("daily");

  const { data: itemsForDisplay = [] } = useAsyncSelector({
    selector: dailyEntryChildrenForDisplay,
    args: { dailyListId: dailyList.id },
  });

  const { data: doneItemsForDisplay = [] } = useAsyncSelector({
    selector: doneDailyEntryChildrenForDisplay,
    args: { dailyListId: dailyList.id },
  });

  const columnRef = useRef<HTMLDivElement>(null);
  const scrollableRef = useRef<HTMLDivElement>(null);
  const [_isOver, setIsOver] = useState(false);

  useEffect(() => {
    if (!dailyList) return;
    invariant(columnRef.current);
    invariant(scrollableRef.current);
    return combine(
      dropTargetForElements({
        element: columnRef.current,
        getData: (): DndModelData => ({
          modelId: dailyList.id,
          modelType: dailyList.type,
        }),
        canDrop: ({ source }) => {
          const data = source.data;
          if (!isModelDNDData(data)) return false;

          return true;
        },
        getIsSticky: () => true,
        onDragEnter: () => setIsOver(true),
        onDragLeave: () => setIsOver(false),
        onDragStart: () => setIsOver(true),
        onDrop: () => setIsOver(false),
      }),
      autoScrollForElements({
        element: scrollableRef.current,
        canScroll: ({ source }) => isModelDNDData(source.data),
      }),
    );
  }, [dailyList]);

  return (
    <div
      ref={columnRef}
      data-focus-column
      data-column-model-id={dailyList.id}
      data-column-model-type={dailyList.type}
      className="flex flex-col w-full"
    >
      <button
        type="button"
        onClick={() => onTaskAdd(dailyList)}
        className="mb-2 flex min-h-11 sm:min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[14px] text-content-tinted-2 transition-colors duration-75 hover:bg-surface-elevated hover:text-content-tinted"
      >
        <Plus className="size-4 shrink-0" aria-hidden />
        <span>Add task</span>
      </button>

      <div ref={scrollableRef} className="flex flex-col gap-2 w-full p-1">
        <SortedTaskList items={itemsForDisplay} mode={sortMode} calendar>
          {(displayData) => (
            <PreloadedTaskComp
              key={displayData.listItem.id}
              item={displayData.item}
              section={displayData.section}
              listItem={displayData.listItem}
              project={displayData.project}
              lastScheduleTime={displayData.lastScheduleTime}
              hasCheclistItems={displayData.hasChecklist}
              alwaysShowProject
              displayLastScheduleTime
            />
          )}
        </SortedTaskList>

        <SortedTaskList items={doneItemsForDisplay} mode={sortMode} calendar>
          {(displayData) => (
            <PreloadedTaskComp
              key={displayData.listItem.id}
              item={displayData.item}
              section={displayData.section}
              listItem={displayData.listItem}
              project={displayData.project}
              lastScheduleTime={displayData.lastScheduleTime}
              hasCheclistItems={displayData.hasChecklist}
              alwaysShowProject
              displayLastScheduleTime
            />
          )}
        </SortedTaskList>
      </div>
    </div>
  );
};

export const DateView = ({ selectedDate }: { selectedDate: Date }) => {
  const startingDate = useMemo(() => startOfDay(selectedDate), [selectedDate]);
  const previousDate = useMemo(() => subDays(selectedDate, 1), [selectedDate]);
  const nextDate = useMemo(() => addDays(selectedDate, 1), [selectedDate]);
  const scrollRestorationId = useMemo(
    () => `date-view-scroll-${format(startingDate, "yyyy-MM-dd")}`,
    [startingDate],
  );

  const { data: dailyLists = [] } = useAsyncSelector({
    selector: dailyListsByDates,
    args: { dates: [startingDate.getTime()] },
  });
  const dispatch = useAsyncDispatch();
  const select = useSelectAsync();
  const { data: inboxId = "" } = useAsyncSelector({
    selector: inboxProjectId,
    args: {},
  });
  const stashOffset = useStashDesktopOffset();

  const handleAddTask = useCallback(
    (dailyList: DailyList) => {
      prepareTextInputFocus();

      void (async () => {
        const task = await dispatch(
          createTaskInList({
            dailyListId: dailyList.id,
            projectId: inboxId,
            listPosition: "prepend",
            sectionPosition: "prepend",
          }),
        );

        const entry = await select({
          selector: dailyEntryByTaskId,
          args: { taskId: task.id },
        });
        if (!entry) return;

        const focusKey = buildFocusKey(entry.id, dailyEntryType);
        useFocusStore.getState().editByKey(focusKey);

        if (focusTaskTitleTextareaByKey(focusKey)) return;

        window.requestAnimationFrame(() => {
          focusTaskTitleTextareaByKey(focusKey);
        });
      })();
    },
    [dispatch, inboxId, select],
  );

  return (
    <div
      data-task-sort-view="daily"
      className="relative flex h-full min-w-0 flex-col overflow-hidden"
    >
      <DayHeader
        selectedDate={startingDate}
        previousDate={previousDate}
        nextDate={nextDate}
        dailyListId={dailyLists[0]?.id}
      />
      <div className="relative min-h-0 flex-1">
        <Stash />
        <div
          data-scroll-restoration-id={scrollRestorationId}
          className="h-full min-w-0 overflow-y-auto"
          style={{
            paddingLeft: stashOffset ? `${stashOffset}px` : undefined,
            transition: "padding-left 200ms ease-out",
          }}
        >
          <div className="mx-auto max-w-2xl px-3 pt-4 pb-24 sm:px-6 sm:pt-8">
            {dailyLists[0] && (
              <SingleDayColumn
                dailyList={dailyLists[0]}
                onTaskAdd={handleAddTask}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/** "Today", "Tomorrow" or the weekday, with the full date as meta. */
const DayHeader = ({
  selectedDate,
  previousDate,
  nextDate,
  dailyListId,
}: {
  selectedDate: Date;
  previousDate: Date;
  nextDate: Date;
  dailyListId: string | undefined;
}) => {
  const spaceId = Route.useParams().spaceId;
  const today = useCurrentDate();
  const isMobile = useIsMobile();
  const dayOffset = differenceInCalendarDays(selectedDate, today);
  const title =
    dayOffset === 0
      ? "Today"
      : dayOffset === 1
        ? "Tomorrow"
        : dayOffset === -1
          ? "Yesterday"
          : format(selectedDate, "EEEE");

  if (isMobile) {
    return (
      <MobileDayHeader
        title={title}
        spaceId={spaceId}
        selectedDate={selectedDate}
        previousDate={previousDate}
        nextDate={nextDate}
        today={today}
        dailyListId={dailyListId}
      />
    );
  }

  return (
    <PageHeader
      title={title}
      meta={
        <>
          {format(
            selectedDate,
            selectedDate.getFullYear() === today.getFullYear()
              ? "EEEE, MMMM d"
              : "EEEE, MMMM d, yyyy",
          )}
          {dailyListId && <DayWorkload dailyListId={dailyListId} showMissing />}
        </>
      }
      actions={
        <>
          <TaskSortControl viewKey="daily" />
          <DateStepper
            view="day"
            spaceId={spaceId}
            selectedDate={selectedDate}
            previousDate={previousDate}
            nextDate={nextDate}
            today={today}
          />
        </>
      }
    />
  );
};
