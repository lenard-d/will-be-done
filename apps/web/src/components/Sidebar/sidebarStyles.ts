import { cn } from "@/lib/utils.ts";

/** Shared look for every sidebar row, so places and projects line up. */
export const sidebarRowClassName = (isActive: boolean) =>
  cn(
    "flex w-full items-center gap-2.5 rounded-md px-2 text-[13px] min-h-11 sm:min-h-8",
    "transition-colors duration-75",
    isActive
      ? "bg-sidebar-accent text-primary"
      : "text-content-tinted hover:bg-sidebar-accent hover:text-content",
  );
