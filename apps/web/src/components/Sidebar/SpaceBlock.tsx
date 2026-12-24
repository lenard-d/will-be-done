import type { ReactNode } from "react";
import { ArrowLeftRight, Keyboard, Search, Settings } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Route } from "@/routes/spaces.$spaceId.tsx";
import { authUtils, isDemoMode } from "@/lib/auth";
import { useSpaceSettingsStore } from "@/components/SpaceSettings/spaceSettingsStore.ts";
import { useSidebar } from "@/components/ui/sidebar.tsx";
import { openCommandPalette } from "@/components/CommandPalette/commandPaletteEvents";

const iconButtonClassName =
  "flex size-11 sm:size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 transition-colors duration-75 hover:bg-sidebar-accent hover:text-content";

const useSpaceName = () => {
  const { spaceId } = Route.useParams();
  return isDemoMode()
    ? "Demo Space"
    : (authUtils.getSpaceName(spaceId) ?? "Space");
};

/** Top of the sidebar: which space this is, how to leave it, and search. */
export function SpaceBlock() {
  const spaceName = useSpaceName();
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <div className="flex items-center gap-1 px-2 pt-2 pb-1 desktop-macos:pt-11">
      <Link
        to="/spaces"
        aria-label="Switch space"
        title="Switch space"
        className="group/space flex min-h-11 sm:min-h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent"
      >
        <span
          aria-hidden
          className="flex size-5 shrink-0 items-center justify-center rounded bg-accent text-[10px] font-semibold leading-none text-white"
        >
          {spaceName.slice(0, 1).toUpperCase()}
        </span>
        <span className="truncate text-[13px] font-medium text-content">
          {spaceName}
        </span>
        <ArrowLeftRight className="size-3 shrink-0 text-content-tinted-2 opacity-0 group-hover/space:opacity-100" />
      </Link>
      <button
        type="button"
        aria-label="Search tasks and commands"
        title="Search (Ctrl/Cmd K)"
        onClick={() => {
          if (isMobile) setOpenMobile(false);
          openCommandPalette();
        }}
        className={iconButtonClassName}
      >
        <Search className="size-4" />
      </button>
    </div>
  );
}

/** Bottom of the sidebar: help and settings for this space. */
export function SpaceFooter({ extra }: { extra?: ReactNode }) {
  const spaceName = useSpaceName();
  const openSettings = useSpaceSettingsStore((s) => s.openSettings);
  const openShortcuts = useSpaceSettingsStore((s) => s.openShortcuts);
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <div className="flex items-center gap-1 border-t border-sidebar-border px-2 py-2">
      <button
        type="button"
        aria-label="Space settings"
        onClick={() => {
          if (isMobile) setOpenMobile(false);
          openSettings(spaceName);
        }}
        className="flex min-h-11 sm:min-h-8 flex-1 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[13px] text-content-tinted hover:bg-sidebar-accent hover:text-content"
      >
        <Settings className="size-4 text-content-tinted-2" />
        Settings
      </button>
      {extra}
      <button
        type="button"
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts"
        onClick={() => {
          if (isMobile) setOpenMobile(false);
          openShortcuts(spaceName);
        }}
        className={iconButtonClassName}
      >
        <Keyboard className="size-4" />
      </button>
    </div>
  );
}
