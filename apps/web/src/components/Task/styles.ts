import { cn } from "@/lib/utils";

export const taskFloatingControlSurface =
  "rounded-sm bg-panel/90 text-content-tinted ";

export const taskFloatingControlDoneSurface =
  "bg-done-panel-tinted/95 text-done-content ";

export const taskFloatingControlHover =
  "hover:bg-panel-hover hover:text-content";

export const taskFloatingControlVisible =
  "group-hover/task:opacity-100 group-focus-within/task:opacity-100";

export const taskFloatingControlButtonClassName = ({
  isVisible,
  isDone,
}: {
  isVisible: boolean;
  isDone: boolean;
}) =>
  cn(
    taskFloatingControlSurface,
    isDone ? taskFloatingControlDoneSurface : taskFloatingControlHover,
    isDone && "hover:bg-done-panel-selected/30 hover:text-done-content",
    "size-5 cursor-pointer opacity-0 transition-opacity focus-visible:opacity-100",
    isVisible && "opacity-100",
    taskFloatingControlVisible,
  );

/**
 * One task row: a single surface with a hairline edge. The keyboard cursor is
 * a strong accent ring (never a faint grey). Items placed on the timeline's
 * project panel keep a dashed outline so they read as "already scheduled".
 * The task nature shows as a thin bar on the leading edge.
 */
export const taskCardClassName = ({
  isFocused,
  isDone,
  isOnTimeline = false,
  nature,
}: {
  isFocused: boolean;
  isDone: boolean;
  isOnTimeline?: boolean;
  nature?: "red" | "green" | "unknown";
}) =>
  cn(
    "group/task relative rounded-lg whitespace-break-spaces [overflow-wrap:anywhere] text-sm ring-1 outline-none transition-[background-color] duration-75",
    "focus-visible:ring-2 focus-visible:ring-accent",
    "[&[data-suppress-focus-visible=true]]:focus-visible:ring-1 [&[data-suppress-focus-visible=true]]:focus-visible:ring-ring",
    isDone ? "bg-done-panel text-done-content" : "bg-panel text-content",
    !isFocused && !isDone && "hover:bg-panel-hover",
    isFocused
      ? isOnTimeline
        ? "ring-ring outline-2 outline-dashed outline-accent"
        : "ring-2 ring-accent bg-panel-hover"
      : isDone
        ? isOnTimeline
          ? "ring-done-ring outline-1 outline-dashed outline-done-panel-selected"
          : "ring-done-ring"
        : isOnTimeline
          ? "ring-ring outline-1 outline-dashed outline-content-tinted-2"
          : "ring-ring hover:ring-ring-hover",
    !isDone &&
      (nature === "red" || nature === "green") &&
      "before:absolute before:left-0 before:top-2.5 before:bottom-2.5 before:w-[3px] before:rounded-r-full",
    !isDone && nature === "red" && "before:bg-nature-red",
    !isDone && nature === "green" && "before:bg-nature-green",
  );

export const taskCardBodyClassName = (_props: {
  isFocused: boolean;
  isDone: boolean;
}) => "rounded-t-lg pb-1";

export const taskCardFooterClassName = ({
  isDone,
}: {
  isDone: boolean;
  nature?: "red" | "green" | "unknown";
}) =>
  cn(
    "flex min-h-6 items-center gap-2 rounded-b-lg px-3 pb-2 text-[12px]",
    isDone ? "text-done-content" : "text-content-tinted-2",
  );

export const taskFloatingIconGroupClassName = ({
  isShifted,
  isDone,
}: {
  isShifted: boolean;
  isDone: boolean;
}) =>
  cn(
    taskFloatingControlSurface,
    isDone && taskFloatingControlDoneSurface,
    "absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center gap-0.5 px-1 transition-transform",
    isShifted && "-translate-x-6",
    "group-hover/task:-translate-x-6 group-focus-within/task:-translate-x-6",
  );
