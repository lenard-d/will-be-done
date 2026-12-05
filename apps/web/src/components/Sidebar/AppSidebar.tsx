import { useState, type ComponentType, type ReactNode } from "react";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import { useAsyncDispatch } from "@will-be-done/hyperdb/react";
import {
  createProject,
  loadSpaceBackup,
  projectsWithTaskStats,
} from "@will-be-done/slices/space";
import { SidebarProjectItem } from "./SidebarProjectItem.tsx";
import { SpaceBlock, SpaceFooter } from "./SpaceBlock.tsx";
import { Sidebar, SidebarRail, useSidebar } from "@/components/ui/sidebar.tsx";
import { Link, useRouterState } from "@tanstack/react-router";
import { Route } from "@/routes/spaces.$spaceId.tsx";
import { format, startOfDay } from "date-fns";
import { useCurrentDate } from "@/components/DaysBoard/hooks.tsx";
import { cn } from "@/lib/utils.ts";
import {
  BarChart3,
  CalendarRange,
  Inbox,
  ListTodo,
  Plus,
  Repeat2,
  Sun,
  Wrench,
} from "lucide-react";
import { promptDialog } from "@/components/ui/prompt-dialog-service";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog.tsx";
import { generateTestBackup } from "@/lib/generateTestData.ts";
import { sidebarRowClassName } from "./sidebarStyles.ts";

const usePathname = () =>
  useRouterState({ select: (state) => state.location.pathname });

/** Icon and label inside a sidebar place link (Today, Timeline, ...). */
const NavItemContent = ({
  icon: Icon,
  label,
  isActive,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  isActive: boolean;
}) => (
  <>
    <Icon
      className={cn(
        "size-4 shrink-0",
        isActive ? "text-accent-text" : "text-content-tinted-2",
      )}
    />
    <span className="flex-1 truncate">{label}</span>
  </>
);

/** Props every place link shares: close the mobile sheet, mark the page. */
const useNavLinkProps = (isActive: boolean) => {
  const { isMobile, setOpenMobile } = useSidebar();
  return {
    onClick: isMobile ? () => setOpenMobile(false) : undefined,
    "aria-current": isActive ? ("page" as const) : undefined,
    className: sidebarRowClassName(isActive),
  };
};

const SectionLabel = ({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) => (
  <div className="flex h-8 items-center justify-between pl-2 pr-1 pt-3">
    <h2 className="text-[12px] font-medium text-content-tinted-2">
      {children}
    </h2>
    {action}
  </div>
);

export const AppSidebar = () => {
  const { spaceId } = Route.useParams();
  const dispatch = useAsyncDispatch();
  const today = useCurrentDate();
  const pathname = usePathname();
  const currentDate = startOfDay(today).getTime();
  const { data: projects = [] } = useAsyncSelector({
    selector: projectsWithTaskStats,
    args: { currentDate },
  });
  const inbox = projects.find(({ project }) => project.isInbox);

  const isToday = pathname.includes("/dates");
  const isTimeline = pathname.includes("/timeline");
  const isAllTasks = pathname.endsWith("/all-tasks");
  const isHabits = pathname.endsWith("/habits");
  const isStats = pathname.endsWith("/stats");
  const todayLink = useNavLinkProps(isToday);
  const timelineLink = useNavLinkProps(isTimeline);
  const allTasksLink = useNavLinkProps(isAllTasks);
  const habitsLink = useNavLinkProps(isHabits);
  const statsLink = useNavLinkProps(isStats);

  const handleAddProjectClick = async () => {
    const title = await promptDialog("Enter project title");
    if (title) {
      await dispatch(createProject({ project: { title }, position: "append" }));
    }
  };

  return (
    <Sidebar
      side="left"
      collapsible="offcanvas"
      className="[&_[data-slot=sidebar-container]]:border-r [&_[data-slot=sidebar-container]]:border-sidebar-border"
    >
      <SidebarRail />
      <SpaceBlock />

      <nav
        aria-label="Space navigation"
        className="flex flex-col gap-px px-2 pt-1"
      >
        <Link
          to="/spaces/$spaceId/dates/$date"
          params={{ spaceId, date: format(today, "yyyy-MM-dd") }}
          {...todayLink}
        >
          <NavItemContent icon={Sun} label="Today" isActive={isToday} />
        </Link>
        <Link
          to="/spaces/$spaceId/timeline"
          params={{ spaceId }}
          {...timelineLink}
        >
          <NavItemContent
            icon={CalendarRange}
            label="Timeline"
            isActive={isTimeline}
          />
        </Link>
        {inbox && (
          <SidebarProjectItem
            project={inbox.project}
            notDoneCount={inbox.notDoneCount}
            overdueCount={inbox.overdueCount}
            icon={<Inbox className="size-4 shrink-0" />}
          />
        )}
        <Link
          to="/spaces/$spaceId/all-tasks"
          params={{ spaceId }}
          {...allTasksLink}
        >
          <NavItemContent
            icon={ListTodo}
            label="All tasks"
            isActive={isAllTasks}
          />
        </Link>
        <Link to="/spaces/$spaceId/habits" params={{ spaceId }} {...habitsLink}>
          <NavItemContent icon={Repeat2} label="Habits" isActive={isHabits} />
        </Link>
        <Link to="/spaces/$spaceId/stats" params={{ spaceId }} {...statsLink}>
          <NavItemContent icon={BarChart3} label="Stats" isActive={isStats} />
        </Link>
      </nav>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
        <SectionLabel
          action={
            <button
              type="button"
              aria-label="Add project"
              title="Add project"
              onClick={() => void handleAddProjectClick()}
              className="flex size-11 sm:size-6 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-sidebar-accent hover:text-content"
            >
              <Plus className="size-3.5" />
            </button>
          }
        >
          Projects
        </SectionLabel>
        <div className="flex flex-col gap-px">
          {projects
            .filter(({ project }) => !project.isInbox)
            .map(({ project, notDoneCount, overdueCount }) => (
              <SidebarProjectItem
                key={project.id}
                project={project}
                notDoneCount={notDoneCount}
                overdueCount={overdueCount}
              />
            ))}
        </div>
      </div>

      <SpaceFooter
        extra={import.meta.env.DEV ? <GenerateTestDataButton /> : null}
      />
    </Sidebar>
  );
};

const GenerateTestDataButton = () => {
  const dispatch = useAsyncDispatch();
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState("5");
  const [sections, setSections] = useState("3");
  const [done, setDone] = useState("10");
  const [todo, setTodo] = useState("10");

  const handleGenerate = () => {
    const n = parseInt(projects, 10) || 0;
    const m = parseInt(sections, 10) || 0;
    const k = parseInt(done, 10) || 0;
    const l = parseInt(todo, 10) || 0;

    const backup = generateTestBackup(n, m, k, l);
    void dispatch(loadSpaceBackup({ backup: backup }));
    setOpen(false);
  };

  const inputClass =
    "w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-content placeholder:text-content-tinted/50 outline-none focus:ring-2 focus:ring-accent/40";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Generate test data (development only)"
        title="Generate test data (development only)"
        className="flex size-8 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-sidebar-accent hover:text-content"
      >
        <Wrench className="size-3.5" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-dialog-bg ring-1 ring-ring border-none gap-5 sm:max-w-sm [&>button]:text-content-tinted">
          <DialogHeader>
            <DialogTitle className="text-[15px] font-semibold text-content">
              Generate test data
            </DialogTitle>
            <DialogDescription className="text-[13px] text-content-tinted">
              This replaces all data in this space.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleGenerate();
            }}
            className="flex flex-col gap-3"
          >
            {(
              [
                ["Projects", projects, setProjects],
                ["Sections per project", sections, setSections],
                ["Done tasks per section", done, setDone],
                ["Todo tasks per section", todo, setTodo],
              ] as const
            ).map(([label, value, setValue]) => (
              <label key={label} className="flex flex-col gap-1">
                <span className="text-[12px] text-content-tinted">{label}</span>
                <input
                  type="number"
                  min="0"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className={inputClass}
                />
              </label>
            ))}

            <DialogFooter className="mt-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-md px-3.5 py-1.5 text-[13px] font-medium text-content-tinted transition-colors hover:text-content hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                Generate data
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};
