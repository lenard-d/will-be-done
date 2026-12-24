import { useMemo } from "react";
import { format, parseISO } from "date-fns";
import {
  activeHabits,
  allHabitCompletions,
  allTasks,
} from "@will-be-done/slices/space";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import { useCurrentDate } from "@/components/DaysBoard/hooks";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils.ts";
import { ActivityDayDetails } from "./ActivityDayDetails";
import { PageHeader } from "@/components/Layout/PageHeader";
import {
  buildHabitStats,
  type ActivityHeatmap as ActivityHeatmapData,
  type DayMetric,
} from "./habitStats";

const intensityClass = (count: number, max: number) => {
  if (count === 0 || max === 0) return "bg-panel-tinted";
  const ratio = count / max;
  if (ratio >= 0.85) return "bg-accent";
  if (ratio >= 0.6) return "bg-accent/75";
  if (ratio >= 0.35) return "bg-accent/45";
  return "bg-accent/20";
};

const ActivityHeatmap = ({ heatmap }: { heatmap: ActivityHeatmapData }) => {
  const max = Math.max(0, ...heatmap.days.map((day) => day.count));
  const weekColumns = `repeat(${heatmap.days.length / 7}, minmax(0, 1fr))`;

  return (
    <section className="min-w-0">
      <h2 className="text-[15px] font-semibold text-content">
        Activity history
      </h2>
      <p className="mt-0.5 text-[13px] text-content-tinted-2">Last 13 weeks</p>
      <div className="mt-4 w-full max-w-sm">
        <div
          className="mb-2 grid gap-1 text-[12px] text-content-tinted-2"
          style={{ gridTemplateColumns: weekColumns }}
          aria-hidden="true"
        >
          {heatmap.monthLabels.map((label) => (
            <span
              key={`${label.label}-${label.weekIndex}`}
              className="last:justify-self-end"
              style={{ gridColumn: label.weekIndex + 1 }}
            >
              {label.label}
            </span>
          ))}
        </div>
        <div
          className="grid grid-flow-col grid-rows-7 gap-1"
          style={{ gridTemplateColumns: weekColumns }}
        >
          {heatmap.days.map((day) =>
            day.isPadding ? (
              <div key={day.date} aria-hidden="true" />
            ) : (
              <ActivityDayDetails
                key={day.date}
                day={day}
                className={cn(
                  "aspect-square w-full rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  intensityClass(day.count, max),
                  day.isToday && "ring-1 ring-accent",
                )}
              />
            ),
          )}
        </div>
      </div>
    </section>
  );
};

const DailyActivityChart = ({ days }: { days: DayMetric[] }) => {
  const max = Math.max(1, ...days.map((day) => day.count));

  return (
    <section className="min-w-0">
      <h2 className="text-[15px] font-semibold text-content">Daily activity</h2>
      <p className="mt-0.5 text-[13px] text-content-tinted-2">Last 30 days</p>
      <div className="mt-4 flex h-44 items-end gap-1 rounded-lg px-1 py-3 sm:gap-1.5">
        {days.map((day) => (
          <ActivityDayDetails
            key={day.date}
            day={day}
            className="flex h-full min-w-0 flex-1 cursor-pointer items-end rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <div
              className={cn(
                "w-full rounded-t-sm bg-accent/50",
                day.isToday && "ring-1 ring-accent",
              )}
              style={{ height: `${Math.max(4, (day.count / max) * 100)}%` }}
            />
          </ActivityDayDetails>
        ))}
      </div>
      <div
        className="mt-2 flex justify-between text-[12px] text-content-tinted-2"
        aria-hidden="true"
      >
        <span>{days[0] && format(parseISO(days[0].date), "MMM d")}</span>
        <span>Today</span>
      </div>
    </section>
  );
};

const formatDays = (days: number) => `${days} ${days === 1 ? "day" : "days"}`;

export const StatsView = () => {
  const { data: tasks = [] } = useAsyncSelector({
    selector: allTasks,
    args: {},
  });
  const { data: habits = [] } = useAsyncSelector({
    selector: activeHabits,
    args: {},
  });
  const { data: completions = [] } = useAsyncSelector({
    selector: allHabitCompletions,
    args: {},
  });
  const today = format(useCurrentDate(), "yyyy-MM-dd");
  const stats = useMemo(
    () => buildHabitStats(tasks, habits, completions, parseISO(today)),
    [tasks, habits, completions, today],
  );
  const blocks = [
    ["Tasks done", stats.totalDone, "All time"],
    ["Habit check-ins", stats.totalHabitCompletions, "All time"],
    ["Done recently", stats.doneLast30Days, "Last 30 days"],
    [
      "Current streak",
      formatDays(stats.currentStreakDays),
      "Days with activity",
    ],
    ["Best streak", formatDays(stats.bestStreakDays), "Days with activity"],
  ] as const;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="Stats" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pt-6 pb-16 sm:px-6">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
            {blocks.map(([label, value, helper]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[13px] text-content-tinted">{label}</dt>
                <dd className="mt-1 text-[26px] leading-8 font-semibold tabular-nums text-content">
                  {value}
                </dd>
                <dd className="text-[12px] text-content-tinted-2">{helper}</dd>
              </div>
            ))}
          </dl>
          <TooltipProvider delayDuration={100}>
            <div className="grid gap-10 xl:grid-cols-2">
              <DailyActivityChart days={stats.last30Days} />
              <ActivityHeatmap heatmap={stats.activityHeatmap} />
            </div>
          </TooltipProvider>
        </div>
      </div>
    </div>
  );
};
