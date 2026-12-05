import { MobileTaskToolbar } from "@/components/Task/MobileTaskToolbar.tsx";

/** Full-window frame for every space page: a flat app surface, no decoration. */
export const GlobalLayout = ({ children }: { children?: React.ReactNode }) => {
  return (
    <div
      data-app-shell
      className="fixed inset-0 w-full h-dvh sm:relative sm:h-screen bg-surface overflow-hidden flex antialiased"
    >
      <div className="relative w-full h-full flex">{children}</div>

      <MobileTaskToolbar />
    </div>
  );
};
