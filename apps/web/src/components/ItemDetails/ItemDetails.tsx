import { useRef, useState, useCallback } from "react";
import {
  AppWindow,
  ArrowLeft,
  MessageSquareText,
  PanelRight,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import { useFocusStore, parseColumnKey } from "@/store/focusSlice.ts";
import {
  dailyEntryType,
  stashEntryType,
  habitById,
  habitType,
  itemExists,
  isHabit,
  isTask,
  isTaskTemplate,
  projectSectionItemById,
} from "@will-be-done/slices/space";
import { useGlobalListener } from "@/components/GlobalListener/hooks.tsx";
import { TaskBody } from "./TaskBody.tsx";
import { TemplateBody } from "./TemplateBody.tsx";
import { HabitBody } from "./HabitBody.tsx";
import { ResizableDivider } from "@/components/DaysBoard/ResizableDivider.tsx";
import { isInputElement } from "@/utils/isInputElement.ts";
import {
  useItemDetailsSize,
  useItemDetailsOpen,
  useItemDetailsEditRequest,
  useItemDetailsLayout,
  itemDetailsLayoutLabels,
  type ItemDetailsLayout,
} from "@/components/ItemDetails/ItemDetailsStore.ts";
import { useIsMobile } from "@/hooks/use-mobile.ts";
import {
  AnchoredItemDetails,
  CenteredItemDetails,
} from "./ItemDetailsOverlay.tsx";

export function ItemDetails() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [isResizing, setIsResizing] = useState(false);
  const focusKey = useFocusStore((s) => s.focusItemKey);
  const parsed = focusKey ? parseColumnKey(focusKey) : null;
  const isItemFocused =
    parsed?.type === "task" ||
    parsed?.type === dailyEntryType ||
    parsed?.type === stashEntryType ||
    parsed?.type === "template" ||
    parsed?.type === habitType;
  const itemId = isItemFocused ? parsed.id : null;
  const { data: taskItemExists = false } = useAsyncSelector({
    selector: itemExists,
    args: { id: itemId ?? "" },
    enabled: !!itemId && parsed?.type !== habitType,
    defaultValue: false,
  });
  const { data: focusedHabit } = useAsyncSelector({
    selector: habitById,
    args: { id: itemId ?? "" },
    enabled: !!itemId && parsed?.type === habitType,
  });
  const isVisible =
    parsed?.type === habitType ? isHabit(focusedHabit) : taskItemExists;

  const width = useItemDetailsSize((s) => s.width);
  const setWidth = useItemDetailsSize((s) => s.setWidth);
  const { isOpen: isPanelOpen, toggle, setOpen } = useItemDetailsOpen();
  const layout = useItemDetailsLayout((s) => s.layout);
  const isMobile = useIsMobile();
  const isOverlay = layout !== "side";
  // Focus may sit inside the floating details, so give it back to the task.
  const closeOverlay = useCallback(() => {
    setOpen(false);
    const key = useFocusStore.getState().focusItemKey;
    if (!key) return;
    document
      .querySelector<HTMLElement>(`[data-focusable-key="${CSS.escape(key)}"]`)
      ?.focus();
  }, [setOpen]);
  const {
    isEditingTitle,
    setIsEditingTitle,
    isEditingDescription,
    setIsEditingDescription,
    isEditingAnyField,
  } = useItemDetailsEditing(itemId);

  // Escape closes panel (not while editing title)
  useGlobalListener("keydown", (e: KeyboardEvent) => {
    // An open floating card closes first and keeps the task selected.
    if (
      e.key === "Escape" &&
      isOverlay &&
      isPanelOpen &&
      isVisible &&
      !isEditingAnyField &&
      !e.defaultPrevented
    ) {
      e.preventDefault();
      closeOverlay();
      return;
    }

    if (e.key === "Escape" && isVisible && !isEditingAnyField) {
      useFocusStore.getState().resetFocus();
      return;
    }

    const noModifiers = !(e.shiftKey || e.ctrlKey || e.metaKey || e.altKey);

    if (
      e.code === "KeyV" &&
      noModifiers &&
      !isEditingAnyField &&
      !e.defaultPrevented
    ) {
      const target =
        e.target instanceof Element ? e.target : document.activeElement;
      if (target && isInputElement(target)) return;

      e.preventDefault();
      toggle();
    }
  });

  const handleResize = useCallback(
    (clientX: number) => {
      const rootRight =
        rootRef.current?.getBoundingClientRect().right ?? window.innerWidth;
      setWidth(rootRight - clientX);
    },
    [setWidth],
  );

  const hasItem = isVisible && !!itemId;

  if (isOverlay) {
    if (isMobile || !isPanelOpen || !hasItem || !itemId || !focusKey) {
      return null;
    }

    const content = (
      <>
        <ItemDetailsHeader onClose={closeOverlay} />
        <ItemDetailsBody
          itemId={itemId}
          isEditingTitle={isEditingTitle}
          setIsEditingTitle={setIsEditingTitle}
          isEditingDescription={isEditingDescription}
          setIsEditingDescription={setIsEditingDescription}
        />
      </>
    );

    return layout === "anchored" ? (
      <AnchoredItemDetails focusKey={focusKey} onClose={closeOverlay}>
        {content}
      </AnchoredItemDetails>
    ) : (
      <CenteredItemDetails onClose={closeOverlay}>
        {content}
      </CenteredItemDetails>
    );
  }

  const panelWidth = isPanelOpen ? width : 0;
  const widthTransitionClass = isResizing
    ? "transition-none"
    : "transition-[width] duration-300 ease-out";
  const buttonTransitionClass = isResizing
    ? "transition-colors"
    : "transition-[right,colors] duration-300 ease-out";

  return (
    <div
      ref={rootRef}
      className={cn(
        "relative h-full flex-shrink-0 z-1000",
        widthTransitionClass,
      )}
      style={{
        width: `${panelWidth}px`,
      }}
    >
      {/* Toggle button */}
      <button
        type="button"
        onClick={toggle}
        aria-label={isPanelOpen ? "Hide details panel" : "Show details panel"}
        aria-expanded={isPanelOpen}
        title={isPanelOpen ? "Hide details (V)" : "Show details (V)"}
        className={cn(
          "absolute top-1/2 -translate-y-1/2 z-10 w-4 h-10 bg-surface-sidebar ring-1 ring-ring rounded-l-md flex justify-center items-center cursor-pointer text-content-tinted-2 hover:bg-surface-raised hover:text-content max-sm:hidden",
          buttonTransitionClass,
        )}
        style={{
          right: `${panelWidth}px`,
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width={3}
          height={6}
          fill="none"
          className={cn("transition-transform duration-300 ease-out", {
            "rotate-180": isPanelOpen,
          })}
        >
          <path
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M2.167.5.5 2.737l1.667 2.237"
          />
        </svg>
      </button>

      {/* Panel content */}
      <div
        className={cn(
          "absolute right-0 top-0 h-full",
          widthTransitionClass,
          "bg-surface-sidebar",
          isPanelOpen && "border-l border-ring",
          "overflow-hidden",
        )}
        style={{
          width: `${panelWidth}px`,
        }}
      >
        {isPanelOpen && (
          <ResizableDivider
            orientation="vertical"
            onResizePosition={handleResize}
            onResizeStart={() => setIsResizing(true)}
            onResizeEnd={() => setIsResizing(false)}
            className="left-0 top-0"
          />
        )}
        <div
          aria-hidden={!isPanelOpen}
          // A closed panel keeps its content mounted; inert keeps Tab out.
          inert={!isPanelOpen}
          data-testid="item-details-panel"
          className={cn(
            "h-full overflow-y-auto transition-[transform,opacity] duration-300 ease-out",
            isPanelOpen
              ? "translate-x-0 opacity-100"
              : "translate-x-6 opacity-0 pointer-events-none",
          )}
          style={{ width: `${width}px` }}
        >
          <ItemDetailsHeader />

          {hasItem && itemId ? (
            <ItemDetailsBody
              itemId={itemId}
              isEditingTitle={isEditingTitle}
              setIsEditingTitle={setIsEditingTitle}
              isEditingDescription={isEditingDescription}
              setIsEditingDescription={setIsEditingDescription}
            />
          ) : (
            <ItemDetailsEmpty />
          )}
        </div>
      </div>
    </div>
  );
}

const layoutIcons: Record<ItemDetailsLayout, LucideIcon> = {
  side: PanelRight,
  anchored: MessageSquareText,
  center: AppWindow,
};

/** Details title, layout choice and, for floating layouts, a close button. */
function ItemDetailsHeader({ onClose }: { onClose?: () => void }) {
  const layout = useItemDetailsLayout((s) => s.layout);
  const setLayout = useItemDetailsLayout((s) => s.setLayout);

  return (
    <div className="sticky top-0 z-10 flex h-12 items-center gap-2 bg-surface-sidebar px-4">
      <h2 className="flex-1 text-[13px] font-medium text-content-tinted">
        Details
      </h2>
      <div
        role="radiogroup"
        aria-label="Details layout"
        className="flex items-center rounded-md ring-1 ring-ring"
      >
        {(Object.keys(layoutIcons) as ItemDetailsLayout[]).map((option) => {
          const Icon = layoutIcons[option];
          const isActive = option === layout;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={itemDetailsLayoutLabels[option]}
              title={itemDetailsLayoutLabels[option]}
              onClick={() => setLayout(option)}
              className={cn(
                "flex size-6 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 transition-colors hover:text-content",
                isActive && "bg-surface-raised text-content",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
            </button>
          );
        })}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          title="Close details (Esc)"
          className="-mr-1.5 flex size-6 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 transition-colors hover:bg-surface-raised hover:text-content"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** Shown when the panel is open but no task, template or habit has focus. */
function ItemDetailsEmpty() {
  return (
    <div className="px-4 pt-8 text-[13px] leading-5 text-content-tinted-2">
      <p className="text-content-tinted">No task selected</p>
      <p className="mt-1">
        Select a task to see its notes, checklist and repeat rule. Press{" "}
        <kbd className="rounded border border-ring px-1 font-sans text-[12px]">
          V
        </kbd>{" "}
        to hide this panel.
      </p>
    </div>
  );
}

export function ItemDetailsPage({
  itemId,
  onBack,
  onItemIdChange,
}: {
  itemId: string;
  onBack: () => void;
  onItemIdChange?: (itemId: string) => void;
}) {
  const { data: isVisible = false } = useAsyncSelector({
    selector: itemExists,
    args: { id: itemId },
  });
  const {
    isEditingTitle,
    setIsEditingTitle,
    isEditingDescription,
    setIsEditingDescription,
  } = useItemDetailsEditing(itemId);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-task-panel/95 text-content shadow-2xl backdrop-blur-sm safari:bg-task-panel safari:backdrop-blur-none">
      <div
        className="sticky top-0 z-10 border-b border-task-panel-divider bg-task-panel/95 px-3 pb-2 backdrop-blur-sm safari:bg-task-panel safari:backdrop-blur-none"
        data-command-palette-swipe-region
        style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}
      >
        <div className="flex h-10 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-content-tinted transition-colors hover:bg-task-panel-hover hover:text-content active:bg-task-panel-hover cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <span className="min-w-0 flex-1 text-center text-sm font-medium text-content">
            Task details
          </span>
          <div aria-hidden className="h-9 w-[68px]" />
        </div>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto"
        style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}
      >
        {isVisible ? (
          <ItemDetailsBody
            itemId={itemId}
            isEditingTitle={isEditingTitle}
            setIsEditingTitle={setIsEditingTitle}
            isEditingDescription={isEditingDescription}
            setIsEditingDescription={setIsEditingDescription}
            onItemIdChange={onItemIdChange}
          />
        ) : (
          <div className="flex h-40 items-center justify-center px-4 text-center text-sm text-content-tinted/60">
            Task details are not available.
          </div>
        )}
      </div>
    </div>
  );
}

function useItemDetailsEditing(itemId: string | null) {
  const [editingFieldKey, setEditingFieldKey] = useState<string | null>(null);
  const titleFieldKey = itemId ? `${itemId}:title` : null;
  const descriptionFieldKey = itemId ? `${itemId}:description` : null;
  const editRequest = useItemDetailsEditRequest((s) => s.request);
  const isDescriptionEditRequested =
    !!itemId &&
    editRequest?.itemId === itemId &&
    editRequest.field === "description";
  const isEditingTitle = editingFieldKey === titleFieldKey;
  const isEditingDescription =
    editingFieldKey === descriptionFieldKey || isDescriptionEditRequested;
  const isEditingAnyField =
    !!itemId &&
    (editingFieldKey?.startsWith(`${itemId}:`) === true ||
      isDescriptionEditRequested);

  const setIsEditingTitle = useCallback(
    (v: boolean) => setEditingFieldKey(v && itemId ? `${itemId}:title` : null),
    [itemId],
  );
  const setIsEditingDescription = useCallback(
    (v: boolean) => {
      if (!v) {
        useItemDetailsEditRequest.getState().clearRequest();
      }

      setEditingFieldKey(v && itemId ? `${itemId}:description` : null);
    },
    [itemId],
  );

  return {
    isEditingTitle,
    setIsEditingTitle,
    isEditingDescription,
    setIsEditingDescription,
    isEditingAnyField,
  };
}

// ─── Body dispatcher ──────────────────────────────────────────────────────────

function ItemDetailsBody({
  itemId,
  isEditingTitle,
  setIsEditingTitle,
  isEditingDescription,
  setIsEditingDescription,
  onItemIdChange,
}: {
  itemId: string;
  isEditingTitle: boolean;
  setIsEditingTitle: (v: boolean) => void;
  isEditingDescription: boolean;
  setIsEditingDescription: (v: boolean) => void;
  onItemIdChange?: (itemId: string) => void;
}) {
  const { data: item } = useAsyncSelector({
    selector: projectSectionItemById,
    args: { id: itemId },
  });
  const { data: habit } = useAsyncSelector({
    selector: habitById,
    args: { id: itemId },
  });

  if (isHabit(habit)) {
    return (
      <HabitBody
        habit={habit}
        isEditingTitle={isEditingTitle}
        setIsEditingTitle={setIsEditingTitle}
      />
    );
  }

  if (isTask(item)) {
    return (
      <TaskBody
        task={item}
        isEditingTitle={isEditingTitle}
        setIsEditingTitle={setIsEditingTitle}
        isEditingDescription={isEditingDescription}
        setIsEditingDescription={setIsEditingDescription}
        onItemIdChange={onItemIdChange}
      />
    );
  }

  if (isTaskTemplate(item)) {
    return (
      <TemplateBody
        template={item}
        isEditingTitle={isEditingTitle}
        setIsEditingTitle={setIsEditingTitle}
        isEditingDescription={isEditingDescription}
        setIsEditingDescription={setIsEditingDescription}
        onItemIdChange={onItemIdChange}
      />
    );
  }

  return null;
}
