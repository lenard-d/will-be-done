import { useSyncExternalStore, type ReactNode } from "react";
import { useDB } from "@will-be-done/hyperdb/react";
import { initialSyncStatus, phaseLabels, syncByDB } from "@/store/syncStatus";

/** Full-page status text while a space opens. Static: no spinner. */
export function LoadingScreen({
  label,
  children,
}: {
  label: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative flex h-dvh w-full items-center justify-center bg-surface px-4 text-content antialiased">
      <div className="absolute inset-x-0 top-0 h-10 [app-region:drag]" />
      <div
        role="status"
        aria-live="polite"
        className="flex w-full max-w-72 flex-col items-center text-center"
      >
        <p className="text-[14px] font-medium">{label}</p>
        {children}
      </div>
    </div>
  );
}

const noop = () => {};

/**
 * Holds the page back until a space that never synced on this device has
 * finished, or failed, its first sync. Without it, a new device shows an
 * empty space until the download lands.
 */
export function InitialSyncGate({ children }: { children: ReactNode }) {
  const sync = syncByDB.get(useDB());
  const pending = useSyncExternalStore(
    (listener) => sync?.initialSync.subscribe(listener) ?? noop,
    () => sync?.initialSync.get() ?? false,
  );
  const status = useSyncExternalStore(
    (listener) => sync?.status.subscribe(listener) ?? noop,
    () => sync?.status.get() ?? initialSyncStatus,
  );

  if (!pending) return children;

  const applying = status.phase === "applying";
  const progress = status.progress?.total ? status.progress : null;

  return (
    <LoadingScreen
      label={
        applying ? "Saving data on this device" : phaseLabels[status.phase]
      }
    >
      <p className="mt-1 text-[12px] leading-relaxed text-content-tinted">
        {applying
          ? "The page can stop for a moment while this finishes."
          : "First sync of this space on this device."}
      </p>
      {progress && (
        <p className="mt-3 text-[12px] text-content-tinted tabular-nums">
          {progress.completed} of {progress.total} batches
        </p>
      )}
    </LoadingScreen>
  );
}
