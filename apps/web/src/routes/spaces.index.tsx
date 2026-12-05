import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { authUtils, isDemoMode } from "@/lib/auth";
import { promptDialog } from "@/components/ui/prompt-dialog-service";
import { AppLogo } from "@/components/Auth/AuthLayout";
import { ChevronRight, Pencil, Plus, Trash2, LogOut } from "lucide-react";
import { initDbStore } from "@/store/load";
import { type SubscribableDB } from "@will-be-done/hyperdb";
import { DBProvider } from "@will-be-done/hyperdb/react";
import {
  useAsyncDispatch,
  useAsyncSelector,
} from "@will-be-done/hyperdb/react";
import {
  listSpaces,
  createSpace,
  updateSpace,
  deleteSpace,
} from "@will-be-done/slices/user";
import { userDBConfig } from "@/store/configs";

export const Route = createFileRoute("/spaces/")({
  component: SpacePage,
  beforeLoad: () => {
    if (isDemoMode()) {
      throw redirect({
        to: "/spaces/$spaceId/dates",
        params: { spaceId: "demo" },
      });
    }

    if (!authUtils.isAuthenticated() || !authUtils.getUserId()) {
      throw redirect({ to: "/login" });
    }
  },
  loader: async () => {
    const userId = authUtils.getUserId();

    if (!userId) {
      throw redirect({ to: "/login" });
    }

    return initDbStore(userDBConfig(userId));
  },
});

function SpacePageComponent() {
  const navigate = useNavigate();

  const { data: spaces = [] } = useAsyncSelector({
    selector: listSpaces,
    args: {},
  });
  const dispatch = useAsyncDispatch();

  useEffect(() => {
    authUtils.setSpaceNames(
      spaces.map((s) => ({ spaceId: s.id, name: s.name })),
    );
  }, [spaces]);

  const handleSignOut = () => {
    authUtils.signOut();
    void navigate({ to: "/login" });
  };

  const handleCreateSpace = async () => {
    const name = await promptDialog("Enter space name:");
    if (!name?.trim()) return;

    const space = await dispatch(createSpace({ name: name }));
    authUtils.setSpaceNames([{ spaceId: space.id, name: space.name }]);
  };

  const handleUpdateSpace = async (spaceId: string, currentName: string) => {
    const name = await promptDialog("Enter new space name:", currentName);
    if (name?.trim() && name !== currentName) {
      await dispatch(updateSpace({ id: spaceId, name: name }));
      authUtils.setSpaceNames([{ spaceId, name }]);
    }
  };

  const handleDeleteSpace = async (spaceId: string, spaceName: string) => {
    const ok = window.confirm(
      `Delete the space "${spaceName}"? Its projects and tasks will no longer be available. You cannot undo this.`,
    );

    if (!ok) return;

    await dispatch(deleteSpace({ id: spaceId }));
  };

  const iconButtonClassName =
    "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-content-tinted-2 hover:bg-surface-elevated hover:text-content sm:size-8";

  return (
    <div className="min-h-dvh bg-surface text-content antialiased">
      <div className="absolute inset-x-0 top-0 z-50 h-10 [app-region:drag]" />
      <main className="mx-auto max-w-2xl px-4 pt-10 pb-16 sm:pt-16 desktop-macos:pt-20">
        <header className="flex items-center gap-3">
          <AppLogo size={28} />
          <h1 className="min-w-0 flex-1 text-[20px] font-semibold">
            Your spaces
          </h1>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-[13px] text-content-tinted hover:bg-surface-elevated hover:text-content sm:h-8"
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </header>
        <p className="mt-2 text-[14px] text-content-tinted">
          A space holds its own projects, days and habits. Open one to continue.
        </p>

        {spaces.length > 0 ? (
          <>
            <ul className="mt-8 divide-y divide-ring border-y border-ring">
              {spaces.map((space) => (
                <li
                  key={space.id}
                  className="group flex items-center gap-1 hover:bg-surface-elevated"
                >
                  <Link
                    to="/spaces/$spaceId/dates"
                    params={{ spaceId: space.id }}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3"
                  >
                    <span
                      aria-hidden
                      className="flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-raised text-[13px] font-semibold text-content-tinted"
                    >
                      {space.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                      {space.name}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-content-tinted-2" />
                  </Link>
                  <div className="flex shrink-0 items-center pr-2 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateSpace(space.id, space.name)
                      }
                      className={iconButtonClassName}
                      aria-label={`Rename ${space.name}`}
                      title="Rename"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleDeleteSpace(space.id, space.name)
                      }
                      className={iconButtonClassName}
                      aria-label={`Delete ${space.name}`}
                      title="Delete"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => void handleCreateSpace()}
              className="mt-4 flex h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-[14px] text-content-tinted hover:bg-surface-elevated hover:text-content sm:h-9"
            >
              <Plus className="size-4" />
              New space
            </button>
          </>
        ) : (
          <div className="mt-12">
            <h2 className="text-[15px] font-medium">No spaces yet</h2>
            <p className="mt-1 text-[14px] text-content-tinted">
              Create a space to start adding tasks.
            </p>
            <button
              type="button"
              onClick={() => void handleCreateSpace()}
              className="mt-5 flex h-11 cursor-pointer items-center gap-2 rounded-md bg-accent px-4 text-[14px] font-medium text-white hover:bg-accent-hover sm:h-9"
            >
              <Plus className="size-4" />
              Create your first space
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

function SpacePage() {
  const newStore = Route.useLoaderData();

  return (
    <DBProvider value={newStore as SubscribableDB}>
      <SpacePageComponent />
    </DBProvider>
  );
}
