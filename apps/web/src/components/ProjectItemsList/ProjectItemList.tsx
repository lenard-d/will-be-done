import { SortedTaskList } from "@/components/TaskSorting/SortedTaskList";
import { TaskSortControl } from "@/components/TaskSorting/TaskSortControl";
import { useTaskSorting } from "@/components/TaskSorting/useTaskSorting";
import { sortTaskItems } from "@/components/TaskSorting/taskSorting";
import { PreloadedTaskComp } from "../Task/Task.tsx";
import { buildFocusKey, useFocusStore } from "@/store/focusSlice.ts";
import { useMemo, useState } from "react";
import { addDays, startOfDay } from "date-fns";
import { useAsyncDispatch } from "@will-be-done/hyperdb/react";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import {
  createProjectSection,
  createTaskInSection,
  deleteProjectSections,
  doneProjectSectionItemsForDisplay,
  moveLeft,
  moveRight,
  type Project,
  projectSectionsByProjectId,
  type ProjectSection,
  projectSectionDoneTasksCount,
  projectSectionItemsForDisplayChildren,
  projectSectionSiblings,
  updateProjectSection,
} from "@will-be-done/slices/space";
import {
  ColumnTitle,
  TasksColumn,
  TasksColumnAction,
  TasksColumnGrid,
} from "@/components/TasksGrid/TasksGrid.tsx";

import {
  AddLeftIcon,
  AddRightIcon,
  MoveLeftIcon,
  MoveRightIcon,
  PencilIcon,
  TrashIcon,
} from "@/components/ui/icons.tsx";
import { promptDialog } from "@/components/ui/prompt-dialog-service";

const ProjectTasksColumn = ({
  project,
  section,
  weekDayTimes,
  revealSectionId,
}: {
  project: Project;
  section: ProjectSection;
  weekDayTimes?: Set<number>;
  revealSectionId?: string;
}) => {
  const dispatch = useAsyncDispatch();

  const isOnDisplayedWeek = (lastScheduleTime: Date | undefined) =>
    !!lastScheduleTime &&
    !!weekDayTimes?.has(startOfDay(lastScheduleTime).getTime());

  const { sortMode } = useTaskSorting(`project:${project.id}`);

  const { data: itemsForDisplay = [] } = useAsyncSelector({
    selector: projectSectionItemsForDisplayChildren,
    args: { projectSectionId: section.id },
  });
  const [isHiddenClicked, setIsHiddenClicked] = useState(false);
  const handleHideClick = () => setIsHiddenClicked((v) => !v);

  // Done tasks stay hidden until asked for; a revealed section shows them.
  const [isDoneShown, setIsDoneShown] = useState(false);
  if (revealSectionId === section.id && (isHiddenClicked || !isDoneShown)) {
    setIsHiddenClicked(false);
    setIsDoneShown(true);
  }
  const { data: doneCount = 0 } = useAsyncSelector({
    selector: projectSectionDoneTasksCount,
    args: { projectSectionId: section.id },
  });
  const { data: doneItemsForDisplay = [] } = useAsyncSelector({
    selector: doneProjectSectionItemsForDisplay,
    args: { projectSectionId: section.id, limited: false },
    enabled: isDoneShown,
  });

  const isHidden =
    isHiddenClicked || (doneCount === 0 && itemsForDisplay.length === 0);
  const handleAddClick = () => {
    if (isHidden) {
      setIsHiddenClicked(false);
    }

    void (async () => {
      const task = await dispatch(
        createTaskInSection({
          projectSectionId: section.id,
          position: "prepend",
        }),
      );

      useFocusStore.getState().editByKey(buildFocusKey(task.id, task.type));
    })();
  };

  const finalDoneIds = useMemo(
    () =>
      isDoneShown
        ? sortTaskItems({ items: doneItemsForDisplay, mode: sortMode })
        : [],
    [doneItemsForDisplay, isDoneShown, sortMode],
  );

  return (
    <TasksColumn
      isHidden={isHidden}
      onHideClick={handleHideClick}
      header={
        <ColumnTitle count={itemsForDisplay.length}>
          {section.title}
        </ColumnTitle>
      }
      columnModelId={section.id}
      columnModelType={section.type}
      onAddClick={handleAddClick}
      actions={
        <>
          <TasksColumnAction
            label="Add column to the left"
            onClick={() => {
              void (async () => {
                const title = await promptDialog("Enter new name");
                if (!title) return;

                const [left, _right] = await dispatch(
                  projectSectionSiblings({ projectSectionId: section.id }),
                );

                await dispatch(
                  createProjectSection({
                    sectionDraft: {
                      projectId: section.projectId,
                      title,
                    },
                    position: [left ?? null, section],
                  }),
                );
              })();
            }}
          >
            <AddLeftIcon />
          </TasksColumnAction>
          <TasksColumnAction
            label="Add column to the right"
            onClick={() => {
              void (async () => {
                const title = await promptDialog("Enter new name");
                if (!title) return;

                const [_left, right] = await dispatch(
                  projectSectionSiblings({ projectSectionId: section.id }),
                );

                await dispatch(
                  createProjectSection({
                    sectionDraft: {
                      projectId: section.projectId,
                      title,
                    },
                    position: [section, right ?? null],
                  }),
                );
              })();
            }}
          >
            <AddRightIcon />
          </TasksColumnAction>
          <TasksColumnAction
            label="Move column to the left"
            onClick={() => {
              void dispatch(moveLeft({ projectSectionId: section.id }));
            }}
          >
            <MoveLeftIcon />
          </TasksColumnAction>
          <TasksColumnAction
            label="Move column to the right"
            onClick={() => {
              void dispatch(moveRight({ projectSectionId: section.id }));
            }}
          >
            <MoveRightIcon />
          </TasksColumnAction>
          <TasksColumnAction
            label="Delete column"
            onClick={() => {
              const confirmed = confirm(
                "Are you sure you want to delete this project section?",
              );
              if (!confirmed) return;

              void dispatch(deleteProjectSections({ ids: [section.id] }));
            }}
          >
            <TrashIcon />
          </TasksColumnAction>
          <TasksColumnAction
            label="Edit column name"
            onClick={() => {
              void (async () => {
                const newTitle = await promptDialog(
                  "Enter new title",
                  section.title,
                );
                if (!newTitle) return;

                await dispatch(
                  updateProjectSection({
                    projectSectionId: section.id,
                    section: {
                      title: newTitle,
                    },
                  }),
                );
              })();
            }}
          >
            <PencilIcon />
          </TasksColumnAction>
        </>
      }
    >
      <div className="flex flex-col gap-2 w-full py-3">
        <SortedTaskList items={itemsForDisplay} mode={sortMode}>
          {(displayData) => {
            return (
              <PreloadedTaskComp
                key={displayData.listItem.id}
                item={displayData.item}
                section={displayData.section}
                listItem={displayData.listItem}
                project={displayData.project}
                lastScheduleTime={displayData.lastScheduleTime}
                displayedUnderProjectId={project.id}
                hasCheclistItems={displayData.hasChecklist}
                displayLastScheduleTime
                isOnTimeline={isOnDisplayedWeek(displayData.lastScheduleTime)}
              />
            );
          }}
        </SortedTaskList>
        {doneCount > 0 && (
          <button
            type="button"
            onClick={() => setIsDoneShown((shown) => !shown)}
            aria-expanded={isDoneShown}
            className="min-h-8 cursor-pointer self-start rounded-md px-3 text-left text-[13px] text-content-tinted-2 transition-colors hover:text-content"
          >
            {isDoneShown ? "Hide done" : `Show ${doneCount} done`}
          </button>
        )}
        <SortedTaskList items={finalDoneIds} mode={sortMode}>
          {(displayData) => {
            return (
              <PreloadedTaskComp
                key={displayData.listItem.id}
                item={displayData.item}
                section={displayData.section}
                listItem={displayData.listItem}
                project={displayData.project}
                lastScheduleTime={displayData.lastScheduleTime}
                displayedUnderProjectId={project.id}
                hasCheclistItems={displayData.hasChecklist}
                displayLastScheduleTime
                isOnTimeline={isOnDisplayedWeek(displayData.lastScheduleTime)}
              />
            );
          }}
        </SortedTaskList>
      </div>
    </TasksColumn>
  );
};

export const ProjectItemsList = ({
  project,
  selectedDate,
  revealSectionId,
  header = <TaskSortControl viewKey={`project:${project.id}`} />,
}: {
  project: Project;
  selectedDate?: Date;
  revealSectionId?: string;
  header?: React.ReactNode;
}) => {
  const { data: sections = [] } = useAsyncSelector({
    selector: projectSectionsByProjectId,
    args: { projectId: project.id },
  });

  const { sortMode } = useTaskSorting(`project:${project.id}`);

  const weekDayTimes = useMemo(() => {
    if (!selectedDate) return undefined;
    const start = startOfDay(selectedDate);
    return new Set(
      Array.from({ length: 7 }, (_, i) => addDays(start, i).getTime()),
    );
  }, [selectedDate]);

  return (
    <div
      data-task-sort-view={`project:${project.id}`}
      data-task-sort-mode={sortMode}
    >
      {header && <div className="flex justify-end px-4 pt-2">{header}</div>}
      <TasksColumnGrid columnsCount={sections.length}>
        {sections.map((group) => (
          <ProjectTasksColumn
            key={group.id}
            section={group}
            revealSectionId={revealSectionId}
            project={project}
            weekDayTimes={weekDayTimes}
          />
        ))}
      </TasksColumnGrid>
    </div>
  );
};
