import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import { type Project } from "@will-be-done/slices/space";
import { cn } from "@/lib/utils.ts";
import { Link, useRouterState } from "@tanstack/react-router";
import { Route } from "@/routes/spaces.$spaceId.tsx";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import {
  draggable,
  dropTargetForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { setCustomNativeDragPreview } from "@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview";
import { preserveOffsetOnSource } from "@atlaskit/pragmatic-drag-and-drop/element/preserve-offset-on-source";
import {
  attachClosestEdge,
  type Edge,
  extractClosestEdge,
} from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import invariant from "tiny-invariant";
import { DndModelData, isModelDNDData } from "@/lib/dnd/models.ts";
import ReactDOM from "react-dom";
import { useSidebar } from "@/components/ui/sidebar.tsx";
import { sidebarRowClassName } from "./sidebarStyles.ts";

type DndState =
  | { type: "idle" }
  | { type: "preview"; container: HTMLElement; rect: DOMRect }
  | { type: "dragging" };

const idleState: DndState = { type: "idle" };
const draggingState: DndState = { type: "dragging" };

const DropIndicator = ({ direction }: { direction: "top" | "bottom" }) => (
  <div
    className={cn(
      "absolute left-0 right-0 w-full bg-accent h-[2px] rounded-full",
      direction === "top" && "top-[-5px]",
      direction === "bottom" && "bottom-[-5px]",
    )}
  />
);

const DragPreview = ({
  title,
  icon,
  style,
}: {
  icon: string;
  title: string;
  style: CSSProperties;
}) => (
  <div
    className="flex items-center px-2 py-1.5 rounded-md bg-surface-raised ring-1 ring-ring"
    style={style}
  >
    <span className="text-base mr-2 flex-shrink-0">{icon}</span>
    <span className="text-content text-sm whitespace-nowrap overflow-hidden text-ellipsis">
      {title}
    </span>
  </div>
);

export const SidebarProjectItem = ({
  project,
  notDoneCount,
  overdueCount,
  icon,
}: {
  project: Project;
  notDoneCount: number;
  overdueCount: number;
  /** Replaces the project emoji, for example the Inbox icon. */
  icon?: ReactNode;
}) => {
  const spaceId = Route.useParams().spaceId;
  const { isMobile, setOpenMobile } = useSidebar();
  const projectId = project.id;

  const isActive = useRouterState({
    select: (s) =>
      s.matches.some(
        (m) =>
          (m.params as Record<string, string>).projectId === projectId ||
          (project.isInbox &&
            (m.params as Record<string, string>).projectId === "inbox"),
      ),
  });

  const [closestEdge, setClosestEdge] = useState<Edge | null>(null);
  const [dndState, setDndState] = useState<DndState>(idleState);
  const [isOver, setIsOver] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!project) return;
    const element = ref.current;
    invariant(element);

    return combine(
      draggable({
        element,
        getInitialData: (): DndModelData => ({
          modelId: project.id,
          modelType: project.type,
        }),
        onGenerateDragPreview: ({ location, source, nativeSetDragImage }) => {
          const rect = source.element.getBoundingClientRect();
          setCustomNativeDragPreview({
            nativeSetDragImage,
            getOffset: preserveOffsetOnSource({
              element,
              input: location.current.input,
            }),
            render({ container }) {
              setDndState({ type: "preview", container, rect });
              return () => setDndState(draggingState);
            },
          });
        },
        onDragStart: () => setDndState(draggingState),
        onDrop: () => setDndState(idleState),
      }),
      dropTargetForElements({
        element,
        canDrop: ({ source }) => {
          const data = source.data;
          if (!isModelDNDData(data)) return false;
          return true;
        },
        getIsSticky: () => true,
        getData: ({ input, element: el }) => {
          const data: DndModelData = {
            modelId: project.id,
            modelType: project.type,
          };
          return attachClosestEdge(data, {
            input,
            element: el,
            allowedEdges: ["top", "bottom"],
          });
        },
        onDragEnter: (args) => {
          const data = args.source.data;
          if (!isModelDNDData(data)) return;
          if (data.modelId !== project.id && data.modelType === project.type) {
            setClosestEdge(extractClosestEdge(args.self.data));
          } else if (data.modelType !== project.type) {
            setIsOver(true);
          }
        },
        onDrag: (args) => {
          const data = args.source.data;
          if (!isModelDNDData(data)) return;
          if (data.modelId !== project.id && data.modelType === project.type) {
            setClosestEdge(extractClosestEdge(args.self.data));
          }
        },
        onDragLeave: () => {
          setClosestEdge(null);
          setIsOver(false);
        },
        onDrop: () => {
          setClosestEdge(null);
          setIsOver(false);
        },
      }),
    );
  }, [project]);

  return (
    <div ref={ref} className="relative">
      {closestEdge === "top" && <DropIndicator direction="top" />}
      <Link
        ref={(el) => {
          if (el) el.draggable = false;
        }}
        to="/spaces/$spaceId/projects/$projectId"
        params={{ spaceId, projectId }}
        aria-current={isActive ? "page" : undefined}
        onClick={isMobile ? () => setOpenMobile(false) : undefined}
        className={cn(
          sidebarRowClassName(isActive),
          isOver && "ring-2 ring-accent bg-accent/10",
        )}
      >
        {icon ? (
          <span
            className={isActive ? "text-accent-text" : "text-content-tinted-2"}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : (
          <span
            className="flex w-4 shrink-0 justify-center text-[13px] leading-none"
            aria-hidden="true"
          >
            {project.icon || "🟡"}
          </span>
        )}
        <span className="flex-1 truncate">{project.title}</span>
        <TaskCounts notDoneCount={notDoneCount} overdueCount={overdueCount} />
      </Link>
      {closestEdge === "bottom" && <DropIndicator direction="bottom" />}
      {dndState.type === "preview" &&
        ReactDOM.createPortal(
          <DragPreview
            title={project.title}
            icon={project.icon || "🟡"}
            style={{
              boxSizing: "border-box",
              width: dndState.rect.width,
              height: dndState.rect.height,
            }}
          />,
          dndState.container,
        )}
    </div>
  );
};

/**
 * Open task count, with overdue tasks first in amber. The visible numbers
 * keep the accessible name short ("Inbox 3"); the title explains them.
 */
export const TaskCounts = ({
  notDoneCount,
  overdueCount,
}: {
  notDoneCount: number;
  overdueCount: number;
}) => {
  if (notDoneCount === 0 && overdueCount === 0) return null;

  const title =
    overdueCount > 0
      ? `${overdueCount} overdue, ${notDoneCount} open`
      : `${notDoneCount} open`;

  return (
    <span
      title={title}
      className="flex shrink-0 items-center gap-1.5 text-[12px] tabular-nums text-content-tinted-2"
    >
      {overdueCount > 0 && (
        <span className="flex items-center gap-1 text-notice">
          <span aria-hidden className="size-1.5 rounded-full bg-notice" />
          {overdueCount}
        </span>
      )}
      <span>{notDoneCount}</span>
    </span>
  );
};
