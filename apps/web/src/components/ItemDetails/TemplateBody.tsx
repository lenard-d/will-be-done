import { useState, useCallback } from "react";
import { CalendarDays, RefreshCw } from "lucide-react";
import { useAsyncDispatch } from "@will-be-done/hyperdb/react";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import { buildFocusKey, useFocusStore } from "@/store/focusSlice.ts";
import {
  createTaskFromTemplate,
  moveTemplateToProject,
  projectSectionsByProjectId,
  projectOfProjectSectionOrDefault,
  type TaskTemplate,
  taskTemplateRuleText,
  updateTemplate,
} from "@will-be-done/slices/space";
import { MoveModal } from "@/components/MoveTaskModel/MoveModel.tsx";
import { RepeatModal } from "@/components/RepeatModal/RepeatModal.tsx";
import { useDescriptionEditing, useTitleEditing } from "./hooks.ts";
import {
  EditableTitle,
  DetailList,
  DetailRow,
  ProjectDetailRow,
  SectionDetailRow,
  EditableDescription,
} from "./shared.tsx";
import { SquareCheckboxIcon } from "@/components/ui/icons.tsx";
import { ChecklistItems } from "@/components/Checklist/Checklist";
import { TimeDetailRows } from "./TimeDetailRows.tsx";
import { formatDetailTime } from "./formatDetailTime.ts";
import { useOpenProject } from "@/hooks/useOpenProject.ts";
import { titleMarkdown, titleText } from "@/lib/plainTitle";
import { descriptionText, sameDescription } from "@/lib/plainDescription";

export function TemplateBody({
  template,
  isEditingTitle,
  setIsEditingTitle,
  isEditingDescription,
  setIsEditingDescription,
  onItemIdChange,
  showTitle = true,
}: {
  template: TaskTemplate;
  isEditingTitle: boolean;
  setIsEditingTitle: (v: boolean) => void;
  isEditingDescription: boolean;
  setIsEditingDescription: (v: boolean) => void;
  onItemIdChange?: (itemId: string) => void;
  /** Off when the template card with its title sits right next to the details. */
  showTitle?: boolean;
}) {
  const dispatch = useAsyncDispatch();
  const templateId = template.id;
  const openProject = useOpenProject();

  const { data: project } = useAsyncSelector({
    selector: projectOfProjectSectionOrDefault,
    args: { projectSectionId: template.projectSectionId },
  });
  const { data: projectSections = [] } = useAsyncSelector({
    selector: projectSectionsByProjectId,
    args: { projectId: project?.id ?? "" },
    enabled: !!project,
    defaultValue: [],
  });
  const { data: ruleText = "" } = useAsyncSelector({
    selector: taskTemplateRuleText,
    args: { id: templateId },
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
    title: titleText(template.title),
    setIsEditingTitle,
    onSave: useCallback(
      (trimmed: string) =>
        void dispatch(
          updateTemplate({
            id: templateId,
            template: {
              title: titleMarkdown(trimmed),
            },
          }),
        ),
      [dispatch, templateId],
    ),
  });

  const {
    editingDescription,
    setDescriptionDraft,
    saveDescription,
    handleDescriptionKeyDown,
    textareaRef: descriptionTextareaRef,
  } = useDescriptionEditing({
    description: descriptionText(template.content ?? ""),
    isEqual: sameDescription,
    isEditingDescription,
    setIsEditingDescription,
    onSave: useCallback(
      (content: string) =>
        void dispatch(
          updateTemplate({ id: templateId, template: { content } }),
        ),
      [dispatch, templateId],
    ),
  });

  const handleConvertToTask = useCallback(() => {
    void (async () => {
      const task = await dispatch(
        createTaskFromTemplate({ taskTemplate: template }),
      );
      useFocusStore.getState().focusByKey(buildFocusKey(task.id, task.type));
      onItemIdChange?.(task.id);
    })();
  }, [template, dispatch, onItemIdChange]);

  const handleRepeatConfirm = useCallback(
    (ruleString: string) => {
      setIsRepeatModalOpen(false);
      void dispatch(
        updateTemplate({
          id: templateId,
          template: {
            repeatRule: ruleString,
          },
        }),
      );
    },
    [dispatch, templateId],
  );

  if (!project) return null;

  return (
    <div className="space-y-3 px-3 py-3">
      {showTitle && (
        <EditableTitle
          icon={
            <RefreshCw
              className="h-4 w-4 text-content shrink-0 mt-0.5"
              strokeWidth={2.5}
            />
          }
          isEditing={isEditingTitle}
          editingTitle={editingTitle}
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
            projectSectionId={template.projectSectionId}
            projectSections={projectSections}
            onChange={(projectSectionId) =>
              void dispatch(
                updateTemplate({
                  id: templateId,
                  template: {
                    projectSectionId: projectSectionId,
                  },
                }),
              )
            }
          />

          <DetailRow icon={<RefreshCw />} label="Repeat">
            <button
              className="-mr-1 cursor-pointer rounded px-1 text-right transition-colors hover:bg-task-panel-hover"
              onClick={() => setIsRepeatModalOpen(true)}
            >
              {ruleText || "custom"}
            </button>
          </DetailRow>

          <TimeDetailRows
            // A typed time must not follow the selection to the next task.
            key={templateId}
            itemId={templateId}
            time={template.time ?? null}
            length={template.durationMinutes ?? null}
            onTimeChange={(time) =>
              void dispatch(
                updateTemplate({ id: templateId, template: { time } }),
              )
            }
            onLengthChange={(durationMinutes) =>
              void dispatch(
                updateTemplate({
                  id: templateId,
                  template: { durationMinutes },
                }),
              )
            }
          />

          <DetailRow icon={<CalendarDays />} label="Created">
            <span className="text-content-tinted">
              {formatDetailTime(template.createdAt)}
            </span>
          </DetailRow>
        </DetailList>

        {/* The checklist border is the divider under the last row. */}
        <div className="space-y-2 text-xs">
          <ChecklistItems
            hasChecklistItems={undefined}
            parentId={templateId}
            parentType={template.type}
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

      <button
        onClick={handleConvertToTask}
        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium text-content-tinted border border-border hover:bg-task-panel-hover hover:text-content transition-colors cursor-pointer"
      >
        <SquareCheckboxIcon className="h-3 w-3" />
        Convert to task
      </button>

      {isMoveProjectModalOpen && (
        <MoveModal
          setIsOpen={setIsMoveProjectModalOpen}
          handleMove={(projectId) => {
            void dispatch(
              moveTemplateToProject({
                templateId: templateId,
                projectId: projectId,
              }),
            );
            setIsMoveProjectModalOpen(false);
          }}
          exceptProjectId={project.id}
        />
      )}

      {isRepeatModalOpen && (
        <RepeatModal
          initialRule={template.repeatRule}
          onConfirm={handleRepeatConfirm}
          onCancel={() => setIsRepeatModalOpen(false)}
        />
      )}
    </div>
  );
}
