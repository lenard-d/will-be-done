import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import { dailyListTasksByState } from "@will-be-done/slices/space";
import { formatTaskLength, sumTaskLengths } from "@/lib/taskLength";

/** Adds "· 4 h 55 min left" to a day's meta line once a task has a length. */
export function DayWorkload({
  dailyListId,
  showMissing = false,
}: {
  dailyListId: string;
  /** Also say how many open tasks the sum cannot include. */
  showMissing?: boolean;
}) {
  const { data: openTasks = [] } = useAsyncSelector({
    selector: dailyListTasksByState,
    args: { dailyListId, state: "todo" },
  });
  const { minutes, withoutLength } = sumTaskLengths(openTasks);
  if (minutes === 0) return null;

  return (
    <>
      {" "}
      · {formatTaskLength(minutes)} left
      {showMissing && withoutLength > 0 && ` + ${withoutLength} without length`}
    </>
  );
}
