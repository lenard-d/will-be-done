import { useMutation, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { isDemoMode } from "@/lib/demoMode";
import { useTRPC } from "@/lib/trpc";

/**
 * Turns the calendar on and off. Shows nothing on a server without the
 * feature, while offline, and in the desktop app, which cannot open Google's
 * consent page in its own window.
 */
export function GoogleCalendarRow({ spaceId }: { spaceId: string }) {
  const trpc = useTRPC();
  const status = useQuery(
    trpc.googleCalendar.status.queryOptions(
      { spaceId },
      { enabled: !isDemoMode() && !window.desktopApi },
    ),
  );
  const connect = useMutation(
    trpc.googleCalendar.connect.mutationOptions({
      onSuccess: ({ url }) => window.location.assign(url),
    }),
  );
  const disconnect = useMutation(
    trpc.googleCalendar.disconnect.mutationOptions({
      onSuccess: () => status.refetch(),
    }),
  );
  if (!status.data) return null;

  const { state, lastError, lastSyncedAt } = status.data;
  const problem = connect.error?.message ?? disconnect.error?.message;
  const isOn = state === "on";
  const description =
    problem ??
    (state === "off"
      ? "Shows tasks with a day and a time in a calendar of their own."
      : state === "reconnect"
        ? `${lastError ?? "Google ended the access."} Connect again to continue.`
        : lastError
          ? `Not up to date: ${lastError}. The app tries again.`
          : lastSyncedAt
            ? `On. Last checked ${format(lastSyncedAt, "MMM d, HH:mm")}.`
            : "On. The first tasks are on their way.");

  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold text-content">
          Google Calendar
        </h3>
        <p className="mt-1 text-xs text-content-tinted" role="status">
          {description}
        </p>
      </div>
      <button
        type="button"
        aria-label={
          isOn ? "Turn off Google Calendar" : "Connect Google Calendar"
        }
        disabled={connect.isPending || disconnect.isPending}
        onClick={() =>
          isOn
            ? disconnect.mutate({ spaceId })
            : connect.mutate({
                spaceId,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              })
        }
        className="shrink-0 cursor-pointer rounded border border-content-tinted/20 bg-surface px-2 py-1 text-xs text-content disabled:opacity-50"
      >
        {isOn ? "Turn off" : "Connect"}
      </button>
    </div>
  );
}
