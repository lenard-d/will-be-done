import { ProjectItemsList } from "@/components/ProjectItemsList/ProjectItemList.tsx";
import { getDOMSiblings } from "@/components/Focus/domNavigation.ts";
import { useGlobalListener } from "@/components/GlobalListener/hooks.tsx";
import { CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import {
  draggable,
  dropTargetForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { setCustomNativeDragPreview } from "@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview";
import { preserveOffsetOnSource } from "@atlaskit/pragmatic-drag-and-drop/element/preserve-offset-on-source";
import { dropTargetForExternal } from "@atlaskit/pragmatic-drag-and-drop/external/adapter";
import {
  attachClosestEdge,
  type Edge,
  extractClosestEdge,
} from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import invariant from "tiny-invariant";
import { DndModelData, isModelDNDData } from "@/lib/dnd/models.ts";
import { cn } from "@/lib/utils.ts";
import ReactDOM from "react-dom";
import { isInputElement } from "@/utils/isInputElement.ts";
import {
  useAsyncDispatch,
  useAsyncSelector,
} from "@will-be-done/hyperdb/react";
import {
  createProject,
  deleteProjects,
  projectsWithTaskStats,
  type Project,
  updateProject,
} from "@will-be-done/slices/space";
import { buildFocusKey, useFocusStore } from "@/store/focusSlice.ts";
import { selectedProject } from "./selectors.ts";
import { PopoverContent, PopoverTrigger } from "@radix-ui/react-popover";
import {
  EmojiPicker,
  EmojiPickerContent,
  EmojiPickerSearch,
} from "@/components/ui/emoji-picker.tsx";
import { Popover } from "@/components/ui/popover.tsx";
import { promptDialog } from "@/components/ui/prompt-dialog-service";
import { useCurrentDate } from "@/components/DaysBoard/hooks.tsx";
import { ResizableDivider } from "@/components/DaysBoard/ResizableDivider.tsx";
import { createJSONStorage, persist } from "zustand/middleware";
import { create } from "zustand";
import { startOfDay } from "date-fns";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { TaskCounts } from "@/components/Sidebar/SidebarProjectItem.tsx";
import { sidebarRowClassName } from "@/components/Sidebar/sidebarStyles.ts";

const MIN_PROJECTS_LIST_WIDTH = 240;
const MAX_PROJECTS_LIST_WIDTH = 520;

type ProjectsListSize = {
  width: number;
  setWidth: (value: number) => void;
};

const useProjectsListSize = create<ProjectsListSize>()(
  persist(
    (set) => ({
      width: 320,
      setWidth: (value: number) => {
        set({
          width: Math.max(
            MIN_PROJECTS_LIST_WIDTH,
            Math.min(MAX_PROJECTS_LIST_WIDTH, value),
          ),
        });
      },
    }),
    {
      name: "projects-list-size",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

const ProjectDragPreview = function TaskPrimitiveComponent({
  title,
  icon,
  style,
}: {
  icon: string;
  title: string;
  style: CSSProperties;
}) {
  return (
    <div
      className={cn(
        "flex items-center px-2 py-1.5 rounded-lg cursor-pointer bg-panel ring-1 ring-ring",
      )}
      style={style}
    >
      <span className="text-base mr-2 flex-shrink-0">{icon}</span>
      <span className="text-content text-sm whitespace-nowrap overflow-hidden text-ellipsis">
        {title}
      </span>
    </div>
  );
};

type State =
  | { type: "idle" }
  | { type: "preview"; container: HTMLElement; rect: DOMRect }
  | { type: "dragging" };

const idleState: State = { type: "idle" };
const draggingState: State = { type: "dragging" };

const DropProjectIndicator = function DropProjectIndicatorComp({
  direction,
}: {
  direction: "top" | "bottom";
}) {
  return (
    <div
      className={cn(
        "absolute left-0 right-0 w-full bg-accent h-[2px] rounded-full",
        direction === "top" && "top-[-5px]",
        direction === "bottom" && "bottom-[-5px]",
      )}
    />
  );
};

const ProjectItem = function ProjectItemComp({
  project,
  notDoneTasksCount,
  overdueTasksCount,
  // onProjectClick,
  isSelected,
  projectLink: ProjectLink,
}: {
  project: Project;
  notDoneTasksCount: number;
  overdueTasksCount: number;
  // onProjectClick: (projectId: string) => void;
  isSelected: boolean;
  projectLink: React.ComponentType<
    React.PropsWithChildren<{
      projectId: string;
      className?: string;
      ref?: React.Ref<HTMLAnchorElement>;
    }>
  >;
}) {
  const focusItemKey = buildFocusKey(project.id, project.type, "ProjectItem");
  const [closestEdge, setClosestEdge] = useState<Edge | "whole" | null>(null);
  const [dndState, setDndState] = useState<State>(idleState);

  const ref = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);

  const isFocused = useFocusStore(
    (s) => !s.isFocusDisabled && s.focusItemKey === focusItemKey,
  );

  const dispatch = useAsyncDispatch();

  useGlobalListener("mousedown", (e: MouseEvent) => {
    const { isFocusDisabled } = useFocusStore.getState();

    if (
      isFocused &&
      ref.current &&
      !ref.current.contains(e.target as Node) &&
      !isFocusDisabled &&
      !e.defaultPrevented
    ) {
      useFocusStore.getState().resetFocus();
    }
  });

  useGlobalListener("keydown", (e: KeyboardEvent) => {
    if (!isFocused) return;
    const { isFocusDisabled } = useFocusStore.getState();

    if (isFocusDisabled || e.defaultPrevented) return;
    const activeElement =
      e.target instanceof Element ? e.target : document.activeElement;
    const isInput = activeElement && isInputElement(activeElement);
    if (isInput) return;

    const noModifiers = !(e.shiftKey || e.ctrlKey || e.metaKey);
    const isAddAfter = noModifiers && (e.code === "KeyA" || e.code === "KeyO");
    const isAddBefore = e.shiftKey && (e.code === "KeyA" || e.code === "KeyO");

    if (e.code === "Backspace" || e.code === "KeyD" || e.code === "KeyX") {
      e.preventDefault();

      const [upKey, downKey] = getDOMSiblings(focusItemKey);

      void dispatch(deleteProjects({ ids: [project.id] }));

      if (downKey) {
        useFocusStore.getState().focusByKey(downKey);
      } else if (upKey) {
        useFocusStore.getState().focusByKey(upKey);
      } else {
        useFocusStore.getState().resetFocus();
      }
    } else if (e.code === "KeyI" && noModifiers) {
      e.preventDefault();

      useFocusStore
        .getState()
        .editByKey(buildFocusKey(project.id, project.type, "ProjectItem"));
    } else if (isAddAfter || isAddBefore) {
      e.preventDefault();

      // TODO: fix it
      // const newProject = project.createSibling(isAddAfter ? "after" : "before");
      // focusSlice.editByKey(
      //   buildFocusKey(newProject.id, newProject.$modelType, "ProjectItem"),
      // );

      return;
    }
  });

  useEffect(() => {
    if (!project) return;
    const element = ref.current;
    invariant(element);

    return combine(
      draggable({
        element: element,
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

              return () => {
                setDndState(draggingState);
              };
            },
          });
        },

        onDragStart: () => setDndState(draggingState),
        onDrop: () => setDndState(idleState),
      }),
      dropTargetForExternal({
        element: element,
      }),
      dropTargetForElements({
        element: element,
        canDrop: ({ source }) => {
          const data = source.data;
          if (!isModelDNDData(data)) return false;

          return true;
        },
        getIsSticky: () => true,
        getData: ({ input, element }) => {
          const data: DndModelData = {
            modelId: project.id,
            modelType: project.type,
          };

          return attachClosestEdge(data, {
            input,
            element,
            allowedEdges: ["top", "bottom"],
          });
        },
        onDragEnter: (args) => {
          const data = args.source.data;

          if (isModelDNDData(data) && data.modelId !== project.id) {
            if (data.modelType === project.type) {
              setClosestEdge(extractClosestEdge(args.self.data));
            } else {
              setClosestEdge("whole");
            }
          }
        },
        onDrag: (args) => {
          const data = args.source.data;

          if (isModelDNDData(data) && data.modelId !== project.id) {
            if (data.modelType === project.type) {
              setClosestEdge(extractClosestEdge(args.self.data));
            } else {
              setClosestEdge("whole");
            }
          }
        },
        onDragLeave: () => {
          setClosestEdge(null);
        },
        onDrop: () => {
          setClosestEdge(null);
        },
      }),
    );
  }, [project]);

  const handleEditClick = async () => {
    if (!project) return;
    const newTitle = await promptDialog(
      "Enter new project title",
      project.title,
    );

    if (newTitle == "" || newTitle == null) {
      return;
    }

    await dispatch(
      updateProject({
        id: project.id,
        project: {
          title: newTitle,
        },
      }),
    );
  };

  const handleDeleteClick = () => {
    if (!project) return;
    const shouldDelete = confirm(
      `Delete "${project.title}" and all its tasks? You cannot undo this.`,
    );
    if (shouldDelete) {
      void dispatch(deleteProjects({ ids: [project.id] }));
    }
  };

  if (!project) return null;

  return (
    <div className="relative">
      {closestEdge == "top" && <DropProjectIndicator direction="top" />}

      <div
        ref={ref}
        data-focusable-key={focusItemKey}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest("button, a")) return;
          linkRef.current?.click();
        }}
        className={cn(
          sidebarRowClassName(isSelected),
          "group cursor-pointer",
          isSelected && "bg-surface-raised",
          isFocused && "ring-2 ring-accent",
          closestEdge == "whole" && "ring-2 ring-accent bg-accent/10",
        )}
      >
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Change icon for ${project.title}`}
              className="flex w-4 flex-shrink-0 cursor-pointer justify-center text-[14px]"
            >
              {project.icon || "🟡"}
            </button>
          </PopoverTrigger>
          <PopoverContent className="z-50 w-fit p-0">
            <EmojiPicker
              className="h-[326px] rounded-lg shadow-md"
              onEmojiSelect={({ emoji }) => {
                void dispatch(
                  updateProject({
                    id: project.id,
                    project: {
                      icon: emoji,
                    },
                  }),
                );
              }}
            >
              <EmojiPickerSearch />
              <EmojiPickerContent />
            </EmojiPicker>
          </PopoverContent>
        </Popover>

        <ProjectLink
          ref={(el) => {
            linkRef.current = el;
            if (el) el.draggable = false;
          }}
          projectId={project.id}
          className="min-w-0 flex-1 truncate"
        >
          {project.title}
        </ProjectLink>

        <div
          className={cn(
            !project.isInbox && "group-hover:hidden group-focus-within:hidden",
          )}
        >
          <TaskCounts
            notDoneCount={notDoneTasksCount}
            overdueCount={overdueTasksCount}
          />
        </div>

        {!project.isInbox && (
          <div className="hidden items-center gap-0.5 group-hover:flex group-focus-within:flex">
            <button
              onClick={() => void handleEditClick()}
              type="button"
              aria-label={`Rename ${project.title}`}
              title="Rename"
              className="flex size-6 cursor-pointer items-center justify-center rounded text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              onClick={handleDeleteClick}
              type="button"
              aria-label={`Delete ${project.title}`}
              title="Delete"
              className="flex size-6 cursor-pointer items-center justify-center rounded text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {closestEdge == "bottom" && <DropProjectIndicator direction="bottom" />}

      {dndState.type === "preview" &&
        ReactDOM.createPortal(
          <ProjectDragPreview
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

export const ProjectView = ({
  marginTop,
  projectLink,
  selectedProjectId,
  selectedDate,
}: {
  marginTop?: boolean;
  projectLink: React.ComponentType<
    React.PropsWithChildren<{
      projectId: string;
      className?: string;
      ref?: React.Ref<HTMLAnchorElement>;
    }>
  >;
  selectedProjectId: string;
  selectedDate?: Date;
}) => {
  const projectsListRef = useRef<HTMLDivElement>(null);
  // const [selectedProjectId, setSelectedProjectId] = useState(inboxId);

  const dispatch = useAsyncDispatch();
  const projectsListWidth = useProjectsListSize((s) => s.width);
  const setProjectsListWidth = useProjectsListSize((s) => s.setWidth);
  const { data: project } = useAsyncSelector({
    selector: selectedProject,
    args: { selectedProjectId },
  });

  const today = useCurrentDate();
  const currentDate = startOfDay(today).getTime();
  const { data: projects = [] } = useAsyncSelector({
    selector: projectsWithTaskStats,
    args: { currentDate },
  });
  const inboxProject = projects.find(({ project }) => project.isInbox);
  const projectsWithoutInbox = projects.filter(
    ({ project }) => !project.isInbox,
  );

  const handleAddProjectClick = async () => {
    const title = await promptDialog("Enter project title");

    if (title) {
      await dispatch(createProject({ project: { title }, position: "append" }));
    }
  };

  const handleProjectsListResize = useCallback(
    (clientX: number) => {
      const rootRight =
        projectsListRef.current?.getBoundingClientRect().right ??
        window.innerWidth;
      setProjectsListWidth(rootRight - clientX);
    },
    [setProjectsListWidth],
  );

  if (!project || !inboxProject) {
    return <div>Project not found</div>;
  }

  return (
    <div className="flex h-full w-full shrink-0">
      <div
        className={cn("overflow-y-auto ", {
          "mt-10": marginTop,
          "-mt-1 pt-1": !marginTop,
        })}
      >
        <ProjectItemsList project={project} selectedDate={selectedDate} />
      </div>
      <div
        ref={projectsListRef}
        data-focus-column
        className="relative ml-auto flex h-full shrink-0 flex-col border-l border-ring bg-surface-sidebar max-sm:hidden"
        style={{ width: `${projectsListWidth}px` }}
      >
        <ResizableDivider
          orientation="vertical"
          onResizePosition={handleProjectsListResize}
          className="left-0 top-0 "
        />
        <div className="flex h-10 shrink-0 items-center justify-between pl-4 pr-2">
          <h2 className="text-[12px] font-medium text-content-tinted-2">
            Projects
          </h2>
          <button
            type="button"
            onClick={() => void handleAddProjectClick()}
            aria-label="Add project"
            title="Add project"
            className="flex size-7 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
          >
            <Plus className="size-4" />
          </button>
        </div>
        <div className="flex h-full flex-col gap-px overflow-x-hidden overflow-y-auto px-2 pb-3">
          <ProjectItem
            projectLink={projectLink}
            project={inboxProject.project}
            notDoneTasksCount={inboxProject.notDoneCount}
            overdueTasksCount={inboxProject.overdueCount}
            isSelected={
              selectedProjectId === "inbox" ||
              selectedProjectId === inboxProject.project.id
            }
          />
          {projectsWithoutInbox.map(
            ({ project, notDoneCount, overdueCount }) => (
              <ProjectItem
                projectLink={projectLink}
                key={project.id}
                project={project}
                notDoneTasksCount={notDoneCount}
                overdueTasksCount={overdueCount}
                isSelected={selectedProjectId === project.id}
              />
            ),
          )}
        </div>
      </div>
    </div>
  );
};
