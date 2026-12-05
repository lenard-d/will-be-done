import {
  useAsyncDispatch,
  useAsyncSelector,
} from "@will-be-done/hyperdb/react";
import {
  deleteProjects,
  inboxProjectId as getInboxProjectId,
  projectById,
  projectTasksCount,
  updateProject,
} from "@will-be-done/slices/space";
import { ProjectTaskPanel } from "@/components/ProjectView/ProjectTaskPanel.tsx";
import { ProjectItemsList } from "@/components/ProjectItemsList/ProjectItemList.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import {
  EmojiPicker,
  EmojiPickerContent,
  EmojiPickerSearch,
} from "@/components/ui/emoji-picker.tsx";
import { useMemo, useRef } from "react";
import { useProjectTaskReveal } from "./useProjectTaskReveal";
import { useIsMobile } from "@/hooks/use-mobile";
import { promptDialog } from "@/components/ui/prompt-dialog-service";
import { Stash } from "@/components/Stash/Stash.tsx";
import { useStashDesktopOffset } from "@/components/Stash/useStashDesktopOffset.ts";
import { MobileTaskHeader } from "@/components/TaskHeader/MobileTaskHeader";
import { DesktopTaskHeader } from "@/components/TaskHeader/DesktopTaskHeader";
import { TaskOptionsMenu } from "@/components/TaskHeader/TaskOptionsMenu";
import { TaskSortControl } from "@/components/TaskSorting/TaskSortControl";
import { PageHeader } from "@/components/Layout/PageHeader";
import { Link, useNavigate } from "@tanstack/react-router";
import { Route as SpaceRoute } from "@/routes/spaces.$spaceId.tsx";
import { Trash2 } from "lucide-react";
import { format } from "date-fns";

/** Shown for a link to a project that was deleted or never existed. */
const ProjectNotFound = () => {
  const { spaceId } = SpaceRoute.useParams();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="Project not found" />
      <div className="mx-auto w-full max-w-md px-6 pt-16 text-[14px] leading-6">
        <p className="text-content">This project does not exist anymore.</p>
        <p className="text-content-tinted-2">
          It was deleted, or the link is wrong.
        </p>
        <div className="mt-5 flex gap-2">
          <Link
            to="/spaces/$spaceId/projects/$projectId"
            params={{ spaceId, projectId: "inbox" }}
            className="flex h-11 items-center rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-accent-hover sm:h-8"
          >
            Open Inbox
          </Link>
          <Link
            to="/spaces/$spaceId/dates/$date"
            params={{ spaceId, date: format(new Date(), "yyyy-MM-dd") }}
            className="flex h-11 items-center rounded-md px-3 text-[13px] text-content-tinted hover:bg-surface-elevated hover:text-content sm:h-8"
          >
            Go to Today
          </Link>
        </div>
      </div>
    </div>
  );
};

const ProjectDetailContent = ({
  projectId,
  revealSectionId,
}: {
  projectId: string;
  revealSectionId?: string;
}) => {
  const dispatch = useAsyncDispatch();
  const scrollRestorationId = useMemo(
    () => `project-view-scroll-${projectId}`,
    [projectId],
  );
  const { data: project, status } = useAsyncSelector({
    selector: projectById,
    args: { id: projectId },
    enabled: projectId !== "",
  });
  const navigate = useNavigate();
  const { spaceId } = SpaceRoute.useParams();

  const { data: taskCount = 0 } = useAsyncSelector({
    selector: projectTasksCount,
    args: { projectId },
  });

  const handleDeleteClick = async () => {
    if (!project) return;
    const shouldDelete = confirm(
      `Delete "${project.title}" and all its tasks? You cannot undo this.`,
    );
    if (!shouldDelete) return;
    await dispatch(deleteProjects({ ids: [project.id] }));
    void navigate({
      to: "/spaces/$spaceId/projects/$projectId",
      params: { spaceId, projectId: "inbox" },
      replace: true,
    });
  };

  const handleTitleClick = async () => {
    if (!project) return;
    const newTitle = await promptDialog(
      "Enter new project title",
      project.title,
    );
    if (newTitle == "" || newTitle == null) return;
    await dispatch(
      updateProject({ id: project.id, project: { title: newTitle } }),
    );
  };

  const isSmallScreen = useIsMobile();
  const stashOffset = useStashDesktopOffset();

  if (!project) {
    return status === "success" ? <ProjectNotFound /> : null;
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <MobileTaskHeader
        title={project.title}
        count={`${taskCount} ${taskCount === 1 ? "task" : "tasks"} to do`}
        menu={
          <TaskOptionsMenu viewKey={`project:${projectId}`}>
            <div className="flex flex-col gap-1">
              <button
                type="button"
                className="min-h-10 cursor-pointer rounded px-2 text-left text-sm hover:bg-panel-hover"
                onClick={() => void handleTitleClick()}
              >
                Rename project
              </button>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="min-h-10 cursor-pointer rounded px-2 text-left text-sm hover:bg-panel-hover"
                  >
                    Change project icon
                  </button>
                </PopoverTrigger>
                <PopoverContent className="z-1100 w-fit max-w-[calc(100vw-1rem)] p-0">
                  <EmojiPicker
                    className="h-[326px] rounded-lg"
                    onEmojiSelect={({ emoji }) => {
                      void dispatch(
                        updateProject({
                          id: project.id,
                          project: { icon: emoji },
                        }),
                      );
                    }}
                  >
                    <EmojiPickerSearch />
                    <EmojiPickerContent />
                  </EmojiPicker>
                </PopoverContent>
              </Popover>
              <button
                type="button"
                className="min-h-10 cursor-pointer rounded px-2 text-left text-sm text-notice hover:bg-panel-hover"
                onClick={() => void handleDeleteClick()}
              >
                Delete project
              </button>
            </div>
          </TaskOptionsMenu>
        }
      />
      {!isSmallScreen && (
        <DesktopTaskHeader
          title={
            <button
              type="button"
              onClick={() => void handleTitleClick()}
              title="Rename project"
              className="block max-w-full cursor-pointer truncate rounded px-1 text-left hover:bg-surface-elevated"
            >
              {project.title}
            </button>
          }
          count={`${taskCount} ${taskCount === 1 ? "task" : "tasks"} to do`}
          icon={
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Change project icon"
                  className="flex size-7 flex-shrink-0 cursor-pointer items-center justify-center rounded-md text-[16px] leading-none hover:bg-surface-elevated"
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
                        project: { icon: emoji },
                      }),
                    );
                  }}
                >
                  <EmojiPickerSearch />
                  <EmojiPickerContent />
                </EmojiPicker>
              </PopoverContent>
            </Popover>
          }
          actions={
            <div className="flex flex-shrink-0 items-center gap-1">
              <TaskSortControl viewKey={`project:${projectId}`} />
              <button
                onClick={() => void handleDeleteClick()}
                type="button"
                aria-label="Delete project"
                title="Delete project"
                className="flex size-7 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          }
        />
      )}
      <div className="relative min-h-0 flex-1">
        <Stash />
        <div
          className="h-full min-w-0"
          style={{
            marginLeft: stashOffset ? `${stashOffset}px` : undefined,
            width: stashOffset ? `calc(100% - ${stashOffset}px)` : undefined,
            transition: "margin-left 200ms ease-out, width 200ms ease-out",
          }}
        >
          <div
            data-scroll-restoration-id={scrollRestorationId}
            id="main-scrollable-area"
            className="h-full min-h-0 overflow-y-auto overscroll-contain sm:flex sm:overflow-y-hidden"
          >
            {isSmallScreen ? (
              <div className="w-full">
                <div className="max-w-lg mx-auto px-4 pb-4">
                  <ProjectTaskPanel
                    projectId={projectId}
                    revealSectionId={revealSectionId}
                    embedded
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-1 min-h-0 overflow-x-auto pb-4">
                <div className="min-w-max h-full px-4">
                  <ProjectItemsList
                    project={project}
                    revealSectionId={revealSectionId}
                    header={null}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ProjectDetailView = ({ projectId }: { projectId: string }) => {
  const { data: inboxProjectId = "" } = useAsyncSelector({
    selector: getInboxProjectId,
    args: {},
  });
  const realProjectId = useMemo(() => {
    return projectId === "inbox" ? inboxProjectId : projectId;
  }, [projectId, inboxProjectId]);

  const rootRef = useRef<HTMLDivElement>(null);
  const revealSectionId = useProjectTaskReveal({
    projectId: realProjectId,
    rootRef,
  });

  return (
    <div ref={rootRef} className="relative h-full min-w-0 overflow-hidden">
      <ProjectDetailContent
        projectId={realProjectId}
        revealSectionId={revealSectionId}
      />
    </div>
  );
};
