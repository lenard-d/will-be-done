import { autoScrollForElements } from "@atlaskit/pragmatic-drag-and-drop-auto-scroll/element";
import invariant from "tiny-invariant";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import { dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { cn } from "@/lib/utils";
import { createContext, use, useEffect, useRef, useState } from "react";
import { Ellipsis } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DndModelData, isModelDNDData } from "@/lib/dnd/models";
import { AnyModelType } from "@will-be-done/slices/space";
import { PlusIcon } from "@/components/ui/icons.tsx";
import { buildFocusKey } from "@/store/focusSlice.ts";

export const TasksColumnGrid = ({
  columnsCount,
  children,
  floatingColumn,
  paddingLeft,
}: {
  columnsCount: number;
  children: React.ReactNode;
  floatingColumn?: React.ReactNode;
  paddingLeft?: number;
}) => {
  return (
    <div
      data-focus-region-direction="row"
      className="relative max-h-full h-full overflow-x-clip"
    >
      {floatingColumn}
      <div
        className="max-h-full h-full overflow-x-auto"
        style={{
          paddingLeft: paddingLeft ? `${paddingLeft}px` : undefined,
          transition: "padding-left 200ms ease-out",
        }}
      >
        <div
          className="grid max-h-full h-full"
          style={{
            gridTemplateColumns: `repeat(${columnsCount}, fit-content(40px))`,
            gridTemplateRows: `1fr`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

/** True for column actions that render as rows of the "Column actions" menu. */
const InColumnMenuContext = createContext(false);

/**
 * One column action. An icon button by default; on phones, where a row of
 * icons does not fit beside the title, a labelled row in the actions menu.
 */
export const TasksColumnAction = ({
  label,
  disabled,
  className,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
  children: React.ReactNode;
}) => {
  if (use(InColumnMenuContext)) {
    return (
      <DropdownMenuItem
        className="min-h-11 gap-3"
        disabled={disabled}
        onSelect={onClick}
      >
        {children}
        {label}
      </DropdownMenuItem>
    );
  }
  return (
    <button
      className={cn(
        "flex size-11 sm:size-7 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content disabled:cursor-default disabled:opacity-30",
        className,
      )}
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
};

const ColumnActionsMenu = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        aria-label={label}
        className="flex size-11 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
      >
        <Ellipsis className="size-4" aria-hidden />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <InColumnMenuContext value={true}>{children}</InColumnMenuContext>
    </DropdownMenuContent>
  </DropdownMenu>
);

// Column actions show on hover or keyboard focus on desktop and always on
// touch screens. "invisible" (not opacity) keeps hidden actions out of the
// tab order and out of accessibility queries.
const actionsVisibilityClassName =
  "sm:invisible sm:group-hover:visible sm:group-focus-within:visible";

type DailyListDndState = { type: "idle" } | { type: "is-task-over" };

const idle: DailyListDndState = { type: "idle" };
const isTaskOver: DailyListDndState = { type: "is-task-over" };

export const TasksColumn = ({
  isHidden,
  onHideClick,
  header,
  columnModelId,
  columnModelType,
  children,
  panelWidth,
  onAddClick,
  addButtonLabel = "Add item",
  actions,
  actionsLabel = "Column actions",
  pinnedActions,
  canDrop,
  isCurrent = false,
}: {
  isHidden: boolean;
  onHideClick: () => void;
  header?: React.ReactNode;
  columnModelId: string;
  columnModelType: AnyModelType;
  children: React.ReactNode;
  panelWidth?: number | string;
  onAddClick?: () => void;
  addButtonLabel?: string;
  /**
   * Rename, move, delete. Pass `TasksColumnAction`s: hidden until hover or
   * focus on desktop, collected in one menu on phones.
   */
  actions?: React.ReactNode;
  /** Name of the phone menu that holds `actions`. */
  actionsLabel?: string;
  /** Always visible, for controls that show state, such as filters. */
  pinnedActions?: React.ReactNode;
  canDrop?: (data: DndModelData) => boolean;
  /** Marks today's column on the timeline with a light accent wash. */
  isCurrent?: boolean;
}) => {
  const isMobile = useIsMobile();
  const columnActions =
    actions && isMobile ? (
      <ColumnActionsMenu label={actionsLabel}>{actions}</ColumnActionsMenu>
    ) : (
      actions
    );
  const columnRef = useRef<HTMLDivElement>(null);
  const scrollableRef = useRef<HTMLDivElement>(null);
  const [dndState, setDndState] = useState<DailyListDndState>(idle);
  const [isPlaceholderFocused, setIsPlaceholderFocused] = useState(false);
  const isOver = dndState.type == "is-task-over";

  useEffect(() => {
    invariant(columnRef.current);
    invariant(scrollableRef.current);
    return combine(
      dropTargetForElements({
        element: columnRef.current,
        getData: (): DndModelData => ({
          modelId: columnModelId,
          modelType: columnModelType,
        }),
        canDrop: ({ source }) => {
          const data = source.data;
          if (!isModelDNDData(data)) return false;
          return canDrop ? canDrop(data) : true;
        },
        getIsSticky: () => true,
        onDragEnter: () => setDndState(isTaskOver),
        onDragLeave: () => setDndState(idle),
        onDragStart: () => setDndState(isTaskOver),
        onDrop: () => setDndState(idle),
      }),
      autoScrollForElements({
        element: scrollableRef.current,
        canScroll: ({ source }) => isModelDNDData(source.data),
      }),
    );
  }, [canDrop, columnModelId, columnModelType]);

  const headerRingClassName =
    (isOver && isHidden) || isPlaceholderFocused ? "ring-2 ring-accent" : "";

  return (
    <div
      data-focus-column
      data-column-model-id={columnModelId}
      data-column-model-type={columnModelType}
      ref={columnRef}
      className={cn(
        "relative flex h-full flex-shrink-0 min-h-0 group rounded-xl px-1.5 transition-colors",
        !isHidden && "flex-col",
        isCurrent && "bg-accent/[0.06]",
        isOver && !isHidden && "bg-surface-elevated",
      )}
      style={
        !isHidden
          ? {
              minWidth:
                typeof panelWidth === "string"
                  ? panelWidth
                  : `${panelWidth ?? 400}px`,
            }
          : {}
      }
    >
      {isHidden ? (
        // A collapsed column is a narrow strip: the title set sideways, then
        // the column actions. Empty columns always collapse, so the actions
        // must live here too (rename, move, delete, add).
        <div className="flex flex-col items-center gap-1 pt-1">
          <button
            type="button"
            aria-expanded={false}
            title="Expand column"
            className={cn(
              "flex flex-shrink-0 cursor-pointer justify-end gap-2 rounded-md px-1 py-2 text-content-tinted hover:bg-surface-elevated hover:text-content",
              headerRingClassName,
            )}
            style={{
              writingMode: "vertical-rl",
              textOrientation: "mixed",
              transform: "rotate(180deg)",
            }}
            onClick={onHideClick}
          >
            {header}
          </button>
          {pinnedActions}
          <div
            className={cn(
              "flex flex-col items-center gap-0.5",
              actionsVisibilityClassName,
            )}
          >
            {onAddClick && (
              <TasksColumnAction label={addButtonLabel} onClick={onAddClick}>
                <PlusIcon />
              </TasksColumnAction>
            )}
            {columnActions}
          </div>
        </div>
      ) : (
        <div className="flex min-h-10 shrink-0 items-center gap-1 px-1 sm:flex-wrap">
          <button
            type="button"
            aria-expanded={true}
            title="Collapse column"
            className={cn(
              "flex min-w-0 max-w-full cursor-pointer items-baseline gap-2 rounded-md px-1.5 py-1 text-left sm:min-w-32 hover:bg-surface-elevated",
              headerRingClassName,
            )}
            onClick={onHideClick}
          >
            {header}
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <div
              className={cn(
                "flex items-center gap-0.5",
                actionsVisibilityClassName,
              )}
            >
              {columnActions}
              {onAddClick && (
                <TasksColumnAction label={addButtonLabel} onClick={onAddClick}>
                  <PlusIcon />
                </TasksColumnAction>
              )}
            </div>
            {pinnedActions}
          </div>
        </div>
      )}
      <div
        className={cn("w-full min-h-0 flex-1 overflow-y-auto", {
          hidden: isHidden,
        })}
        ref={scrollableRef}
        tabIndex={-1}
      >
        <div className={cn("flex flex-col gap-2 w-full px-0.5 pb-4")}>
          {children}
        </div>
      </div>
      {onAddClick && (
        <div
          data-focus-placeholder
          data-focusable-key={buildFocusKey(
            columnModelId,
            columnModelType,
            "Column",
          )}
          tabIndex={0}
          className="absolute w-0 h-0 overflow-hidden"
          onFocus={() => setIsPlaceholderFocused(true)}
          onBlur={() => setIsPlaceholderFocused(false)}
          onKeyDown={(e) => {
            const noModifiers = !(e.shiftKey || e.ctrlKey || e.metaKey);
            if (noModifiers && (e.code === "KeyO" || e.code === "KeyA")) {
              e.preventDefault();
              onAddClick();
            }
          }}
        />
      )}
    </div>
  );
};

/**
 * Column title for boards: name, optional meta (a date) and open count.
 * Works both in the open header and in the sideways collapsed strip.
 */
export const ColumnTitle = ({
  children,
  meta,
  count,
  isCurrent = false,
}: {
  children: React.ReactNode;
  meta?: React.ReactNode;
  count?: number;
  isCurrent?: boolean;
}) => (
  <>
    <span
      className={cn(
        "truncate whitespace-nowrap text-[14px] font-semibold",
        isCurrent ? "text-accent-text" : "text-content",
      )}
    >
      {children}
    </span>
    {meta != null && (
      <span className="whitespace-nowrap text-[12px] text-content-tinted-2">
        {meta}
      </span>
    )}
    {count != null && count > 0 && (
      // The count is visual only, so the button name stays the column title.
      <span
        aria-hidden
        className="whitespace-nowrap text-[12px] tabular-nums text-content-tinted-2"
      >
        {count}
      </span>
    )}
  </>
);
