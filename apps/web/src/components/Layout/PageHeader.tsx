import type { ComponentProps, ReactNode } from "react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/**
 * The one header every space page uses: sidebar toggle, title, a quiet meta
 * line and the page's actions on the right. Same height and place on every
 * page, so the eye finds the title and actions without reading. On a
 * narrow screen the actions wrap to a second row instead of cutting the
 * title.
 */
export function PageHeader({
  title,
  meta,
  icon,
  actions,
  className,
  ...headerProps
}: {
  title: ReactNode;
  meta?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
} & Omit<ComponentProps<"header">, "title">) {
  return (
    <header
      {...headerProps}
      data-command-palette-swipe-region
      className={cn(
        "flex min-h-12 shrink-0 flex-wrap items-center gap-x-2 px-2 sm:px-3 [app-region:no-drag]",
        className,
      )}
    >
      <SidebarTrigger className="size-11 sm:size-7 shrink-0 cursor-pointer text-content-tinted-2 hover:text-content" />
      {icon}
      <div className="flex min-w-36 flex-1 items-baseline gap-2">
        <h1 className="min-w-0 max-w-full shrink-0 truncate text-[15px] font-semibold text-content">
          {title}
        </h1>
        {meta != null && (
          <p
            role="status"
            className="min-w-0 truncate text-[13px] tabular-nums text-content-tinted-2"
          >
            {meta}
          </p>
        )}
      </div>
      {actions != null && (
        <div className="ml-auto flex shrink-0 items-center gap-1 max-sm:pb-1">
          {actions}
        </div>
      )}
    </header>
  );
}
