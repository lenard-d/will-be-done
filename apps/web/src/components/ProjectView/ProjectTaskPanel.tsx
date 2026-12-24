import { Plus } from "lucide-react";
import { SortedTaskList } from "@/components/TaskSorting/SortedTaskList";
import { TaskSortControl } from "@/components/TaskSorting/TaskSortControl";
import { useTaskSorting } from "@/components/TaskSorting/useTaskSorting";
import { sortTaskItems } from "@/components/TaskSorting/taskSorting";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAsyncDispatch } from "@will-be-done/hyperdb/react";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import {
  createProjectSection,
  createTaskInSection,
  deleteProjectSections,
  doneProjectSectionItemsForDisplay,
  moveLeft,
  moveRight,
  projectByIdOrDefault,
  projectSectionsByProjectId,
  projectSectionByIdOrDefault,
  projectSectionDoneTasksCount,
  projectSectionItemsForDisplayChildren,
  updateProjectSection,
} from "@will-be-done/slices/space";
import { PreloadedTaskComp } from "@/components/Task/Task.tsx";
import {
  buildFocusKey,
  focusTaskTitleTextareaByKey,
  prepareTextInputFocus,
  useFocusStore,
} from "@/store/focusSlice.ts";
import { cn } from "@/lib/utils.ts";
import { dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { DndModelData, isModelDNDData } from "@/lib/dnd/models.ts";
import invariant from "tiny-invariant";
import { promptDialog } from "@/components/ui/prompt-dialog-service";

const ArrowUp = () => (
  <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
    <path
      d="M4 7V1M1 4l3-3 3 3"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ArrowDown = () => (
  <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
    <path
      d="M4 1v6M1 4l3 3 3-3"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const TrashIcon = () => (
  <svg width="9" height="10" viewBox="0 0 9 10" fill="none">
    <path
      d="M7 2.5V8C7 8.276 6.776 8.5 6.5 8.5H2.5C2.224 8.5 2 8.276 2 8V2.5M1 2.5H8M3 2.5V1.5C3 1.224 3.224 1 3.5 1H5.5C5.776 1 6 1.224 6 1.5V2.5"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SectionSection = ({
  projectSectionId,
  projectId,
  revealSectionId,
}: {
  projectSectionId: string;
  projectId: string;
  revealSectionId?: string;
}) => {
  const dispatch = useAsyncDispatch();
  const columnRef = useRef<HTMLDivElement>(null);
  const [isDndOver, setIsDndOver] = useState(false);
  const [isPlaceholderFocused, setIsPlaceholderFocused] = useState(false);

  const { data: section } = useAsyncSelector({
    selector: projectSectionByIdOrDefault,
    args: { id: projectSectionId },
  });

  const { sortMode } = useTaskSorting(`project:${projectId}`);

  const { data: itemsForDisplay = [] } = useAsyncSelector({
    selector: projectSectionItemsForDisplayChildren,
    args: { projectSectionId: section?.id ?? projectSectionId },
  });

  // Done tasks stay hidden until asked for; a revealed section shows them.
  const [isDoneShown, setIsDoneShown] = useState(false);
  if (revealSectionId === projectSectionId && !isDoneShown)
    setIsDoneShown(true);
  const { data: doneCount = 0 } = useAsyncSelector({
    selector: projectSectionDoneTasksCount,
    args: { projectSectionId },
  });
  const { data: doneItemsForDisplay = [] } = useAsyncSelector({
    selector: doneProjectSectionItemsForDisplay,
    args: { projectSectionId, limited: false },
    enabled: isDoneShown,
  });

  useEffect(() => {
    if (!section) return;
    invariant(columnRef.current);
    return dropTargetForElements({
      element: columnRef.current,
      getData: (): DndModelData => ({
        modelId: projectSectionId,
        modelType: section.type,
      }),
      canDrop: ({ source }) => {
        const data = source.data;
        if (!isModelDNDData(data)) return false;
        return true;
      },
      getIsSticky: () => true,
      onDragEnter: () => setIsDndOver(true),
      onDragLeave: () => setIsDndOver(false),
      onDragStart: () => setIsDndOver(true),
      onDrop: () => setIsDndOver(false),
    });
  }, [section, projectSectionId]);

  const visibleDoneIds = useMemo(
    () =>
      isDoneShown
        ? sortTaskItems({ items: doneItemsForDisplay, mode: sortMode })
        : [],
    [doneItemsForDisplay, isDoneShown, sortMode],
  );

  const handleTitleClick = async () => {
    if (!section) return;
    const newTitle = await promptDialog("Section name", section.title);
    if (newTitle == null || newTitle === "") return;
    await dispatch(
      updateProjectSection({ projectSectionId, section: { title: newTitle } }),
    );
  };

  const handleAddTask = () => {
    prepareTextInputFocus();

    void (async () => {
      const task = await dispatch(
        createTaskInSection({ projectSectionId, position: "prepend" }),
      );
      const focusKey = buildFocusKey(task.id, "task");
      useFocusStore.getState().editByKey(focusKey);

      if (focusTaskTitleTextareaByKey(focusKey)) return;

      window.requestAnimationFrame(() => {
        focusTaskTitleTextareaByKey(focusKey);
      });
    })();
  };

  const handleDelete = () => {
    if (!section) return;
    if (confirm(`Delete section "${section.title}"?`)) {
      void dispatch(deleteProjectSections({ ids: [projectSectionId] }));
    }
  };

  if (!section) return null;

  return (
    <div className="mb-5">
      {/* Section header */}
      <div
        className={cn("flex items-center gap-1 mb-1 pl-1 rounded-md", {
          "ring-2 ring-accent": isDndOver || isPlaceholderFocused,
        })}
      >
        <button
          type="button"
          onClick={() => void handleTitleClick()}
          title="Rename section"
          className="min-h-11 min-w-0 flex-1 cursor-pointer truncate text-left text-[14px] font-semibold text-content"
        >
          {section.title || <span className="opacity-40">Untitled</span>}
        </button>

        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            type="button"
            onClick={() =>
              void dispatch(moveLeft({ projectSectionId: projectSectionId }))
            }
            className="flex size-11 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
            title="Move up"
            aria-label="Move section up"
          >
            <ArrowUp />
          </button>
          <button
            type="button"
            onClick={() =>
              void dispatch(moveRight({ projectSectionId: projectSectionId }))
            }
            className="flex size-11 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
            title="Move down"
            aria-label="Move section down"
          >
            <ArrowDown />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="flex size-11 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
            title="Delete section"
            aria-label="Delete section"
          >
            <TrashIcon />
          </button>
        </div>
      </div>

      {/* Add task button */}
      <button
        type="button"
        onClick={handleAddTask}
        className="mb-2 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-[14px] text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
      >
        <Plus className="size-4" aria-hidden />
        <span>Add task</span>
      </button>

      <div
        ref={columnRef}
        data-focus-column
        data-column-model-id={projectSectionId}
        data-column-model-type={section.type}
        className="relative"
      >
        <div className="flex flex-col gap-2">
          <SortedTaskList items={itemsForDisplay} mode={sortMode}>
            {(displayData) => (
              <PreloadedTaskComp
                key={displayData.listItem.id}
                item={displayData.item}
                section={displayData.section}
                listItem={displayData.listItem}
                project={displayData.project}
                lastScheduleTime={displayData.lastScheduleTime}
                displayedUnderProjectId={projectId}
                hasCheclistItems={displayData.hasChecklist}
                displayLastScheduleTime
              />
            )}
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
          <SortedTaskList items={visibleDoneIds} mode={sortMode}>
            {(displayData) => (
              <PreloadedTaskComp
                key={displayData.listItem.id}
                item={displayData.item}
                section={displayData.section}
                listItem={displayData.listItem}
                project={displayData.project}
                lastScheduleTime={displayData.lastScheduleTime}
                displayedUnderProjectId={projectId}
                hasCheclistItems={displayData.hasChecklist}
                displayLastScheduleTime
              />
            )}
          </SortedTaskList>
        </div>
        <div
          data-focus-placeholder
          data-focusable-key={buildFocusKey(
            projectSectionId,
            section.type,
            "Column",
          )}
          tabIndex={0}
          className="absolute w-0 h-0 overflow-hidden outline-none"
          onFocus={() => setIsPlaceholderFocused(true)}
          onBlur={() => setIsPlaceholderFocused(false)}
          onKeyDown={(e) => {
            const noModifiers = !(e.shiftKey || e.ctrlKey || e.metaKey);
            if (noModifiers && (e.code === "KeyO" || e.code === "KeyA")) {
              e.preventDefault();
              handleAddTask();
            }
          }}
        />
      </div>
    </div>
  );
};

const AddSectionButton = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="mt-1 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-[14px] text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
  >
    <Plus className="size-4" aria-hidden />
    <span>Add section</span>
  </button>
);

export const ProjectTaskPanel = ({
  projectId,
  revealSectionId,
  embedded = false,
}: {
  projectId: string;
  revealSectionId?: string;
  embedded?: boolean;
}) => {
  const dispatch = useAsyncDispatch();
  const { sortMode } = useTaskSorting(`project:${projectId}`);
  const { data: project } = useAsyncSelector({
    selector: projectByIdOrDefault,
    args: { id: projectId },
  });

  const { data: sections = [] } = useAsyncSelector({
    selector: projectSectionsByProjectId,
    args: { projectId: projectId },
  });

  const handleAddSection = async () => {
    const title = await promptDialog("Section name");
    if (!title) return;
    await dispatch(
      createProjectSection({
        sectionDraft: { projectId, title },
        position: "append",
      }),
    );
  };

  if (embedded) {
    return (
      <div
        data-task-sort-view={`project:${projectId}`}
        data-task-sort-mode={sortMode}
        data-focus-region-direction="column"
        className="flex flex-col gap-1"
      >
        {sections.map((section) => (
          <SectionSection
            key={section.id}
            projectSectionId={section.id}
            projectId={projectId}
            revealSectionId={revealSectionId}
          />
        ))}
        <AddSectionButton onClick={() => void handleAddSection()} />
      </div>
    );
  }

  if (!project) return null;

  return (
    <div
      data-task-sort-view={`project:${projectId}`}
      data-task-sort-mode={sortMode}
      className="h-full flex flex-col"
    >
      <div className="flex items-center gap-2 px-4 py-3 shrink-0">
        <span className="text-base">{project.icon || "🟡"}</span>
        <span className="text-sm font-semibold text-content truncate">
          {project.title}
        </span>
        <div className="ml-auto">
          <TaskSortControl viewKey={`project:${projectId}`} />
        </div>
      </div>
      <div
        data-focus-region-direction="column"
        className="flex-1 overflow-y-auto px-3 pb-4"
      >
        {sections.map((section) => (
          <SectionSection
            key={section.id}
            projectSectionId={section.id}
            projectId={projectId}
            revealSectionId={revealSectionId}
          />
        ))}
        <AddSectionButton onClick={() => void handleAddSection()} />
      </div>
    </div>
  );
};
