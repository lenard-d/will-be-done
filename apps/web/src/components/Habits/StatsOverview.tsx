import { Flame } from "lucide-react";
import { cn } from "@/lib/utils.ts";
import { ActivityDayDetails } from "./ActivityDayDetails";
import type { HabitStats } from "./habitStats";

const STREAK_STRIP_DAYS = 14;

const dayWord = (days: number) => (days === 1 ? "day" : "days");

// The current streak with the last two weeks behind it and the distance to the
// best streak. A day counts when it has a done task or a habit check-in.
const StreakSummary = ({ stats }: { stats: HabitStats }) => {
  const { currentStreakDays: current, bestStreakDays: best } = stats;
  const recentDays = stats.last30Days.slice(-STREAK_STRIP_DAYS);
  const progress = best === 0 ? 0 : Math.min(1, current / best);

  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[13px] text-content-tinted">
        <Flame className="size-3.5 text-notice" aria-hidden="true" />
        Current streak
      </p>
      <p className="mt-1.5 flex items-baseline gap-1.5 text-content">
        <span className="text-[44px] leading-none font-semibold tabular-nums">
          {current}
        </span>
        <span className="text-[17px] text-content-tinted">
          {dayWord(current)}
        </span>
      </p>

      <div
        className="mt-5 grid max-w-md gap-1"
        style={{
          gridTemplateColumns: `repeat(${STREAK_STRIP_DAYS}, minmax(0, 1fr))`,
        }}
      >
        {recentDays.map((day) => (
          <ActivityDayDetails
            key={day.date}
            day={day}
            className={cn(
              "aspect-square w-full cursor-pointer rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              day.count > 0 ? "bg-accent" : "bg-panel-tinted",
              day.isToday &&
                "ring-1 ring-accent ring-offset-2 ring-offset-surface",
            )}
          />
        ))}
      </div>
      <div
        className="mt-1.5 flex max-w-md justify-between text-[12px] text-content-tinted-2"
        aria-hidden="true"
      >
        <span>2 weeks ago</span>
        <span>Today</span>
      </div>

      <div className="mt-5 max-w-md">
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="text-content-tinted">Best streak</span>
          <span className="tabular-nums text-content">
            {best} {dayWord(best)}
          </span>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel-tinted"
          role="progressbar"
          aria-label="Current streak compared with the best streak"
          aria-valuemin={0}
          aria-valuemax={best}
          aria-valuenow={Math.min(current, best)}
        >
          <div
            className="h-full rounded-full bg-accent"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
};

// The top of the Stats page: the streak first, then the totals.
export const StatsOverview = ({ stats }: { stats: HabitStats }) => {
  const totals = [
    ["Tasks done", stats.totalDone, "All time"],
    ["Habit check-ins", stats.totalHabitCompletions, "All time"],
    [
      "Last 30 days",
      stats.doneLast30Days,
      `${stats.averageDoneLast30Days} per day`,
    ],
  ] as const;

  return (
    <section
      aria-label="Overview"
      className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12"
    >
      <StreakSummary stats={stats} />
      <dl className="grid grid-cols-3 content-start gap-x-3 gap-y-6 sm:gap-x-6">
        {totals.map(([label, value, helper]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[13px] text-content-tinted">{label}</dt>
            <dd className="mt-1.5 text-[28px] leading-8 font-semibold tabular-nums text-content">
              {value}
            </dd>
            <dd className="mt-0.5 text-[12px] text-content-tinted-2">
              {helper}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
