import { Folder, Hash, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import TextareaAutosize from "react-textarea-autosize";

// Editable title

export function EditableTitle({
  icon,
  isEditing,
  editingTitle,
  titleClassName,
  setTitleDraft,
  handleTitleKeyDown,
  textareaRef,
  saveTitle,
  setIsEditingTitle,
  ariaLabel,
}: {
  icon: React.ReactNode;
  isEditing: boolean;
  editingTitle: string;
  titleClassName?: string;
  setTitleDraft: (v: string) => void;
  handleTitleKeyDown: (e: React.KeyboardEvent) => void;
  textareaRef: (el: HTMLTextAreaElement | null) => void;
  saveTitle: () => void;
  setIsEditingTitle: (v: boolean) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      data-details-title
      className="flex items-start gap-2 whitespace-break-spaces [overflow-wrap:anywhere]"
    >
      <div className="shrink-0">{icon}</div>
      <TextareaAutosize
        ref={isEditing ? textareaRef : undefined}
        value={editingTitle}
        onChange={(e) => setTitleDraft(e.target.value)}
        onKeyDown={handleTitleKeyDown}
        onFocus={() => setIsEditingTitle(true)}
        onBlur={saveTitle}
        placeholder="Untitled"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        data-gramm="false"
        data-gramm_editor="false"
        data-enable-grammarly="false"
        aria-label={ariaLabel}
        className={cn(
          "flex-1 resize-none bg-transparent text-[15px] font-medium leading-snug focus:outline-none placeholder:italic placeholder:text-content-tinted",
          titleClassName ?? "text-content",
        )}
      />
    </div>
  );
}

// ─── DetailRow ────────────────────────────────────────────────────────────────

/** Property rows with hairlines between them. */
export function DetailList({ children }: { children: React.ReactNode }) {
  return (
    <div className="divide-y divide-task-panel-divider/60 text-[13px]">
      {children}
    </div>
  );
}

/** One property: label on the left, value on the right, both centered. */
export function DetailRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-8 items-center gap-3 py-1">
      <span className="flex shrink-0 items-center gap-2 text-content-tinted [&>svg]:size-3.5">
        {icon}
        {label}
      </span>
      <div
        data-detail-value
        className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-x-1 text-right text-content"
      >
        {children}
      </div>
    </div>
  );
}

export function EditableDescription({
  editingDescription,
  setDescriptionDraft,
  handleDescriptionKeyDown,
  textareaRef,
  saveDescription,
  setIsEditingDescription,
}: {
  editingDescription: string;
  setDescriptionDraft: (v: string) => void;
  handleDescriptionKeyDown: (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => void;
  textareaRef: (el: HTMLTextAreaElement | null) => void;
  saveDescription: () => void;
  setIsEditingDescription: (v: boolean) => void;
}) {
  return (
    <TextareaAutosize
      ref={textareaRef}
      value={editingDescription}
      onChange={(e) => setDescriptionDraft(e.target.value)}
      onKeyDown={handleDescriptionKeyDown}
      onFocus={() => setIsEditingDescription(true)}
      onBlur={saveDescription}
      minRows={4}
      className="w-full rounded-md border border-task-panel-ring/30 bg-task-panel-hover/40 px-2 py-1.5 text-xs leading-5 text-content resize-none focus:outline-none focus:ring-1 focus:ring-accent placeholder:italic placeholder:text-content-tinted"
      placeholder="Add a description"
      aria-label="Edit task description"
    />
  );
}

// ─── ProjectDetailRow ─────────────────────────────────────────────────────────

export function ProjectDetailRow({
  project,
  onOpenClick,
  onEditClick,
}: {
  project: { id: string; icon: string; title: string };
  onOpenClick: () => void;
  onEditClick: () => void;
}) {
  return (
    <DetailRow icon={<Folder />} label="Project">
      <span className="inline-flex min-w-0 items-center gap-1">
        <button
          className="min-w-0 cursor-pointer truncate rounded px-1 text-right transition-colors hover:bg-task-panel-hover"
          onClick={onOpenClick}
        >
          {project.icon || "🟡"} {project.title}
        </button>
        <button
          type="button"
          title="Move to project"
          aria-label="Move to project"
          className="-mr-1 cursor-pointer rounded p-0.5 text-content-tinted transition-colors hover:bg-task-panel-hover hover:text-content"
          onClick={onEditClick}
        >
          <Pencil className="h-3 w-3" />
        </button>
      </span>
    </DetailRow>
  );
}

// ─── SectionDetailRow ────────────────────────────────────────────────────────

export function SectionDetailRow({
  projectSectionId,
  projectSections,
  onChange,
}: {
  projectSectionId: string;
  projectSections: { id: string; title: string }[];
  onChange: (projectSectionId: string) => void;
}) {
  return (
    <DetailRow icon={<Hash />} label="Section">
      <select
        value={projectSectionId}
        onChange={(e) => onChange(e.target.value)}
        className="-mr-1 cursor-pointer rounded bg-transparent px-1 text-right text-content transition-colors [text-align-last:right] hover:bg-task-panel-hover focus:outline-none"
      >
        {projectSections.map((section) => (
          <option
            key={section.id}
            value={section.id}
            className="bg-panel text-content"
          >
            {section.title}
          </option>
        ))}
      </select>
    </DetailRow>
  );
}
