import { useState, useCallback } from "react";
import {
  Calendar,
  CalendarDays,
  Clock,
  RefreshCw,
  Pencil,
  X as XIcon,
} from "lucide-react";
import { format } from "date-fns";
import { useAsyncDispatch, useSelectAsync } from "@will-be-done/hyperdb/react";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import { buildFocusKey, useFocusStore } from "@/store/focusSlice.ts";
import {
  createTaskTemplateFromTask,
  dailyEntryByTaskId,
  dailyEntryDateOfTask,
  deleteTemplates,
  moveTaskToProject,
  projectSectionsByProjectId,
  projectOfProjectSectionOrDefault,
  setDailyEntryTime,
  type Task,
  taskTemplateById,
  taskTemplateRuleText,
  toggleTaskState,
  updateTask,
  updateTemplate,
} from "@will-be-done/slices/space";
import { CheckboxComp, ChecklistItems } from "@/components/Checklist/Checklist";
import { MoveModal } from "@/components/MoveTaskModel/MoveModel.tsx";
import { RepeatModal } from "@/components/RepeatModal/RepeatModal.tsx";
import { TaskDatePicker } from "@/components/Task/TaskDatePicker.tsx";
import { useDescriptionEditing, useTitleEditing } from "./hooks.ts";
import {
  EditableTitle,
  DetailList,
  DetailRow,
  ProjectDetailRow,
  SectionDetailRow,
  EditableDescription,
} from "./shared.tsx";
import { TimeDetailRows } from "./TimeDetailRows.tsx";
import { formatDetailTime } from "./formatDetailTime.ts";
import { useOpenProject } from "@/hooks/useOpenProject.ts";
import { titleMarkdown, titleText } from "@/lib/plainTitle";
import { descriptionText, sameDescription } from "@/lib/plainDescription";

export function TaskBody({
  task,
  isEditingTitle,
  setIsEditingTitle,
  isEditingDescription,
  setIsEditingDescription,
  onItemIdChange,
  showTitle = true,
}: {
  task: Task;
  isEditingTitle: boolean;
  setIsEditingTitle: (v: boolean) => void;
  isEditingDescription: boolean;
  setIsEditingDescription: (v: boolean) => void;
  onItemIdChange?: (itemId: string) => void;
  /** Off when the task card with its title sits right next to the details. */
  showTitle?: boolean;
}) {
  const dispatch = useAsyncDispatch();
  const select = useSelectAsync();
  const taskId = task.id;
  const openProject = useOpenProject();

  const { data: project } = useAsyncSelector({
    selector: projectOfProjectSectionOrDefault,
    args: { projectSectionId: task.projectSectionId },
  });
  const { data: projectSections = [] } = useAsyncSelector({
    selector: projectSectionsByProjectId,
    args: { projectId: project?.id ?? "" },
    enabled: !!project,
    defaultValue: [],
  });
  const { data: scheduleDate } = useAsyncSelector({
    selector: dailyEntryDateOfTask,
    args: { taskId: taskId },
  });
  const { data: dailyEntry } = useAsyncSelector({
    selector: dailyEntryByTaskId,
    args: { taskId },
  });

  const taskTemplateId = task.templateId ?? null;
  const { data: template } = useAsyncSelector({
    selector: taskTemplateById,
    args: { id: taskTemplateId ?? "" },
    enabled: !!taskTemplateId,
    defaultValue: undefined,
  });
  const { data: ruleText = "" } = useAsyncSelector({
    selector: taskTemplateRuleText,
    args: { id: taskTemplateId ?? "" },
    enabled: !!taskTemplateId,
    defaultValue: "",
  });

  const [isMoveProjectModalOpen, setIsMoveProjectModalOpen] = useState(false);
  const [isRepeatModalOpen, setIsRepeatModalOpen] = useState(false);

  const {
    editingTitle,
    setTitleDraft,
    saveTitle,
    handleTitleKeyDown,
    textareaRef,
  } = useTitleEditing({
    title: titleText(task.title),
    setIsEditingTitle,
    onSave: useCallback(
      (trimmed: string) =>
        void dispatch(
          updateTask({ id: taskId, task: { title: titleMarkdown(trimmed) } }),
        ),
      [dispatch, taskId],
    ),
  });

  const {
    editingDescription,
    setDescriptionDraft,
    saveDescription,
    handleDescriptionKeyDown,
    textareaRef: descriptionTextareaRef,
  } = useDescriptionEditing({
    description: descriptionText(task.content ?? ""),
    isEqual: sameDescription,
    isEditingDescription,
    setIsEditingDescription,
    onSave: useCallback(
      (content: string) =>
        void dispatch(updateTask({ id: taskId, task: { content } })),
      [dispatch, taskId],
    ),
  });

  const saveTime = useCallback(
    async (time: string | null) => {
      // The date can be cleared while a typed time still waits to be saved.
      const entry = await select({
        selector: dailyEntryByTaskId,
        args: { taskId },
      });
      if (entry) await dispatch(setDailyEntryTime({ taskId, time }));
    },
    [dispatch, select, taskId],
  );

  const handleRemoveRepeat = useCallback(() => {
    if (!task.templateId) return;
    if (
      window.confirm(
        "Remove repeat template? This will unlink all generated tasks.",
      )
    ) {
      void dispatch(deleteTemplates({ taskTemplateIds: [task.templateId] }));
    }
  }, [task.templateId, dispatch]);

  const handleRepeatConfirm = useCallback(
    (ruleString: string) => {
      setIsRepeatModalOpen(false);
      if (task.templateId) {
        void dispatch(
          updateTemplate({
            id: task.templateId,
            template: {
              repeatRule: ruleString,
            },
          }),
        );
      } else {
        void (async () => {
          const template = await dispatch(
            createTaskTemplateFromTask({
              task: task,
              now: Date.now(),
              data: {
                repeatRule: ruleString,
              },
            }),
          );

          useFocusStore
            .getState()
            .focusByKey(buildFocusKey(template.id, template.type));
          onItemIdChange?.(template.id);
        })();
      }
    },
    [task, dispatch, onItemIdChange],
  );

  if (!project) return null;

  return (
    <div className="space-y-3 px-3 py-3">
      {showTitle && (
        <EditableTitle
          icon={
            <CheckboxComp
              checked={task.state === "done"}
              onChange={() => void dispatch(toggleTaskState({ taskId }))}
            />
          }
          isEditing={isEditingTitle}
          editingTitle={editingTitle}
          titleClassName={
            task.state === "done"
              ? "line-through text-content-tinted"
              : "text-content"
          }
          setTitleDraft={setTitleDraft}
          handleTitleKeyDown={handleTitleKeyDown}
          textareaRef={textareaRef}
          saveTitle={saveTitle}
          setIsEditingTitle={setIsEditingTitle}
        />
      )}

      <div>
        <DetailList>
          <ProjectDetailRow
            project={project}
            onOpenClick={() => openProject(project.id)}
            onEditClick={() => setIsMoveProjectModalOpen(true)}
          />

          <SectionDetailRow
            projectSectionId={task.projectSectionId}
            projectSections={projectSections}
            onChange={(projectSectionId) =>
              void dispatch(
                updateTask({
                  id: taskId,
                  task: {
                    projectSectionId: projectSectionId,
                  },
                }),
              )
            }
          />

          <DetailRow icon={<Calendar />} label="Scheduled">
            <TaskDatePicker
              taskId={taskId}
              currentDate={scheduleDate}
              trigger={
                <button className="-mr-1 cursor-pointer rounded px-1 text-right transition-colors hover:bg-task-panel-hover">
                  {scheduleDate ? (
                    format(scheduleDate, "MMM d, yyyy")
                  ) : (
                    <span className="text-content-tinted">No date</span>
                  )}
                </button>
              }
            />
          </DetailRow>

          <TimeDetailRows
            // A typed time must not follow the selection to the next task.
            key={taskId}
            itemId={taskId}
            time={dailyEntry && (dailyEntry.time ?? null)}
            length={task.durationMinutes ?? null}
            onTimeChange={saveTime}
            onLengthChange={(durationMinutes) =>
              void dispatch(
                updateTask({ id: taskId, task: { durationMinutes } }),
              )
            }
          />

          <DetailRow icon={<RefreshCw />} label="Repeat">
            {taskTemplateId ? (
              <>
                <span>{ruleText || "custom"}</span>
                <button
                  onClick={() => setIsRepeatModalOpen(true)}
                  title="Edit repeat"
                  aria-label="Edit repeat"
                  className="cursor-pointer rounded p-0.5 text-content-tinted transition-colors hover:bg-task-panel-hover hover:text-content"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  onClick={handleRemoveRepeat}
                  title="Remove repeat"
                  aria-label="Remove repeat"
                  className="-mr-1 cursor-pointer rounded p-0.5 text-content-tinted transition-colors hover:bg-task-panel-hover hover:text-content"
                >
                  <XIcon className="h-3 w-3" />
                </button>
              </>
            ) : (
              <button
                onClick={() => setIsRepeatModalOpen(true)}
                title="Make repeating"
                aria-label="Make repeating"
                className="-mr-1 cursor-pointer rounded px-1 text-content-tinted transition-colors hover:bg-task-panel-hover hover:text-content"
              >
                Never
              </button>
            )}
          </DetailRow>

          <DetailRow icon={<CalendarDays />} label="Created">
            <span className="text-content-tinted">
              {formatDetailTime(task.createdAt)}
            </span>
          </DetailRow>

          {!!task.lastToggledAt && (
            <DetailRow icon={<Clock />} label="Last toggled">
              <span className="text-content-tinted">
                {formatDetailTime(task.lastToggledAt)}
              </span>
            </DetailRow>
          )}
        </DetailList>

        {/* The checklist border is the divider under the last row. */}
        <div className="space-y-2 text-xs">
          <ChecklistItems
            hasChecklistItems={undefined}
            parentId={taskId}
            parentType={task.type}
            editTrigger="always"
            showAddItem
            className="border-task-panel-divider/60"
          />

          <EditableDescription
            editingDescription={editingDescription}
            setDescriptionDraft={setDescriptionDraft}
            handleDescriptionKeyDown={handleDescriptionKeyDown}
            textareaRef={descriptionTextareaRef}
            saveDescription={saveDescription}
            setIsEditingDescription={setIsEditingDescription}
          />
        </div>
      </div>

      {isMoveProjectModalOpen && (
        <MoveModal
          setIsOpen={setIsMoveProjectModalOpen}
          handleMove={(projectId) => {
            void dispatch(moveTaskToProject({ taskId, projectId }));
            setIsMoveProjectModalOpen(false);
          }}
          exceptProjectId={project.id}
        />
      )}

      {isRepeatModalOpen && (
        <RepeatModal
          initialRule={template?.repeatRule}
          onConfirm={handleRepeatConfirm}
          onCancel={() => setIsRepeatModalOpen(false)}
        />
      )}
    </div>
  );
}
