import { GlobalListener } from "@/components/GlobalListener/GlobalListener.tsx";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { KeyPressedCtxProvider } from "@/components/GlobalListener/KeyPressedCtxProvider.tsx";
import {
  Outlet,
  redirect,
  createFileRoute,
  useRouterState,
} from "@tanstack/react-router";
import { type SubscribableDB } from "@will-be-done/hyperdb";
import { DBProvider } from "@will-be-done/hyperdb/react";
import { initDbStore } from "@/store/load.ts";
import { authUtils, isDemoMode } from "@/lib/auth";
import { demoSpaceDBConfig, spaceDBConfig } from "@/store/configs";
import { useFocusStore } from "@/store/focusSlice.ts";
import { CommandPalette } from "@/components/CommandPalette/CommandPalette.tsx";
import { SpaceSettingsModal } from "@/components/SpaceSettings/SpaceSettingsModal";
import { useSpaceSettingsStore } from "@/components/SpaceSettings/spaceSettingsStore";
import { useEffect } from "react";
import {
  InitialSyncGate,
  LoadingScreen,
} from "@/components/Layout/InitialSyncGate";

export const Route = createFileRoute("/spaces/$spaceId")({
  component: RouteComponent,
  beforeLoad: ({ params }) => {
    return {
      spaceDbPromise: loadSpaceDb(params.spaceId),
    };
  },
  loader: ({ context }) => {
    return context.spaceDbPromise;
  },
  pendingComponent: () => <LoadingScreen label="Loading space" />,
});

async function loadSpaceDb(spaceId: string) {
  if (isDemoMode()) return initDbStore(demoSpaceDBConfig());

  const userId = authUtils.getUserId();
  if (!authUtils.isAuthenticated() || !userId) {
    throw redirect({ to: "/login" });
  }

  authUtils.setLastUsedSpaceId(spaceId);
  // The member's user ID marks who created new rows.
  return initDbStore(spaceDBConfig(spaceId, { kind: "member", userId }));
}

function RouteComponent() {
  const newStore = Route.useLoaderData();
  const { open, spaceName, closeSettings } = useSpaceSettingsStore();

  return (
    <DBProvider value={newStore as SubscribableDB}>
      <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
        <InitialSyncGate>
          <KeyPressedCtxProvider>
            <div className="relative h-full">
              <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-10 [app-region:drag]" />

              <GlobalListener />
              <CommandPalette />
              <ResetFocusOnNavigate />

              <Outlet />
              <SpaceSettingsModal
                open={open}
                spaceName={spaceName}
                onClose={closeSettings}
              />
            </div>
          </KeyPressedCtxProvider>
        </InitialSyncGate>
      </ThemeProvider>
    </DBProvider>
  );
}

function ResetFocusOnNavigate() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    useFocusStore.getState().resetFocus();
  }, [pathname]);

  return null;
}
