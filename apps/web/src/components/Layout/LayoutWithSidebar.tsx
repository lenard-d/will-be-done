import { useEffect } from "react";
import { useSidebarStore } from "@/store/sidebarStore.ts";
import { AppSidebar } from "@/components/Sidebar/AppSidebar.tsx";
import {
  SidebarInset,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar.tsx";
import { TOGGLE_SIDEBAR_EVENT } from "@/components/CommandPalette/CommandPalette.tsx";

function SidebarCommandBridge() {
  const { toggleSidebar } = useSidebar();

  useEffect(() => {
    window.addEventListener(TOGGLE_SIDEBAR_EVENT, toggleSidebar);
    return () =>
      window.removeEventListener(TOGGLE_SIDEBAR_EVENT, toggleSidebar);
  }, [toggleSidebar]);

  return null;
}

export const LayoutWithSidebar = ({
  children,
  sidePanel,
}: {
  children: React.ReactNode;
  sidePanel?: React.ReactNode;
}) => {
  const sidebarWidth = useSidebarStore((s) => s.width);
  const setSidebarWidth = useSidebarStore((s) => s.setWidth);

  return (
    <SidebarProvider
      defaultOpen={true}
      className="min-h-0 h-full w-full"
      width={sidebarWidth}
      onWidthChange={setSidebarWidth}
    >
      <SidebarCommandBridge />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded-md focus:bg-surface-raised focus:px-3 focus:py-2 focus:text-[13px] focus:text-content"
      >
        Skip to content
      </a>
      <AppSidebar />
      <SidebarInset className="min-h-0 min-w-0 flex-row bg-transparent">
        <div
          id="main-content"
          tabIndex={-1}
          className="relative flex min-h-0 min-w-0 flex-1 flex-col outline-none"
        >
          {children}
        </div>
        {sidePanel}
      </SidebarInset>
    </SidebarProvider>
  );
};
