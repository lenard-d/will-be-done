import { useIsMobile } from "@/hooks/use-mobile";
import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { openCommandPalette } from "@/components/CommandPalette/commandPaletteEvents";

export function MobileTaskHeader({
  title,
  count,
  menu,
}: {
  title: string;
  count: ReactNode;
  menu: ReactNode;
}) {
  const isMobile = useIsMobile();
  if (!isMobile) return null;
  return (
    <header
      data-command-palette-swipe-region
      className="flex min-h-13 shrink-0 items-center px-2 py-1 sm:hidden [app-region:no-drag]"
    >
      <SidebarTrigger className="size-11 shrink-0 cursor-pointer text-content-tinted hover:text-content" />
      <div className="min-w-0 flex-1 px-1">
        <h1 className="truncate text-[17px] leading-[22px] font-semibold text-content">
          {title}
        </h1>
        <p
          role="status"
          className="truncate text-[13px] leading-[18px] tabular-nums text-content-secondary"
        >
          {count}
        </p>
      </div>
      <button
        type="button"
        aria-label="Search tasks and commands"
        onClick={openCommandPalette}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-content-tinted hover:bg-surface-elevated hover:text-content"
      >
        <Search className="size-[18px]" aria-hidden />
      </button>
      {menu}
    </header>
  );
}
