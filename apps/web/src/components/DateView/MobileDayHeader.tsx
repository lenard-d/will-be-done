import { useId } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { format, isSameDay } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { DatePickerPopover } from "@/components/Layout/DatePickerPopover";
import { DayWorkload } from "./DayWorkload";
import { TaskOptionsMenu } from "@/components/TaskHeader/TaskOptionsMenu";

const stepClassName =
  "flex size-11 shrink-0 items-center justify-center rounded-md text-content-tinted hover:bg-surface-elevated hover:text-content";

const toDateParam = (date: Date) => format(date, "yyyy-MM-dd");

/**
 * Day page header on phones: everything on one row. The title opens the
 * calendar, which also holds the way back to today. Sorting sits in the same
 * options menu as on the other mobile task pages.
 */
export function MobileDayHeader({
  title,
  spaceId,
  selectedDate,
  previousDate,
  nextDate,
  today,
  dailyListId,
}: {
  title: string;
  spaceId: string;
  selectedDate: Date;
  previousDate: Date;
  nextDate: Date;
  today: Date;
  dailyListId: string | undefined;
}) {
  const navigate = useNavigate();
  const dateId = useId();

  return (
    <header
      data-command-palette-swipe-region
      className="flex min-h-13 shrink-0 items-center px-2 py-1 [app-region:no-drag]"
    >
      <SidebarTrigger className="size-11 shrink-0 cursor-pointer text-content-tinted hover:text-content" />
      <div className="relative min-w-0 flex-1 px-1">
        <h1 className="text-[17px] leading-[22px] font-semibold text-content">
          <DatePickerPopover
            align="start"
            // Clears the date line below the title.
            sideOffset={26}
            selectedDate={selectedDate}
            onSelect={(date) =>
              void navigate({
                to: "/spaces/$spaceId/dates/$date",
                params: { spaceId, date: toDateParam(date) },
              })
            }
            footer={(close) =>
              !isSameDay(selectedDate, today) && (
                <div className="px-3 pb-3">
                  <Link
                    to="/spaces/$spaceId/dates/$date"
                    params={{ spaceId, date: toDateParam(today) }}
                    onClick={close}
                    aria-label="Jump to today"
                    className="flex h-11 items-center justify-center rounded-md border border-border text-sm text-content hover:bg-surface-elevated"
                  >
                    Today
                  </Link>
                </div>
              )
            }
            trigger={
              // The ::after layer makes the date line below tappable too.
              <button
                type="button"
                aria-describedby={dateId}
                className="flex max-w-full cursor-pointer items-center gap-1 rounded-md outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-accent"
              >
                <span className="truncate">{title}</span>
                <ChevronDown
                  className="size-3.5 shrink-0 text-content-tinted"
                  aria-hidden
                />
              </button>
            }
          />
        </h1>
        <p
          id={dateId}
          role="status"
          className="flex overflow-hidden text-[13px] leading-[18px] tabular-nums text-content-secondary"
        >
          {/* On a narrow phone the date gets shorter, not the open work. */}
          <span className="truncate">
            {format(
              selectedDate,
              selectedDate.getFullYear() === today.getFullYear()
                ? "EEE, MMM d"
                : "EEE, MMM d, yyyy",
            )}
          </span>
          {dailyListId && (
            <span className="shrink-0 whitespace-pre">
              <DayWorkload dailyListId={dailyListId} />
            </span>
          )}
        </p>
      </div>
      <Link
        to="/spaces/$spaceId/dates/$date"
        params={{ spaceId, date: toDateParam(previousDate) }}
        className={stepClassName}
        aria-label="Previous day"
      >
        <ChevronLeft className="size-4" />
      </Link>
      <Link
        to="/spaces/$spaceId/dates/$date"
        params={{ spaceId, date: toDateParam(nextDate) }}
        className={stepClassName}
        aria-label="Next day"
      >
        <ChevronRight className="size-4" />
      </Link>
      <TaskOptionsMenu
        viewKey="daily"
        triggerClassName="text-content-tinted hover:text-content"
      />
    </header>
  );
}
