import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { format, isSameDay } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import { Calendar } from "@/components/ui/calendar.tsx";
import { cn } from "@/lib/utils";

const stepClassName =
  "flex size-11 sm:size-7 items-center justify-center rounded-md text-content-tinted hover:bg-surface-elevated hover:text-content";

type DateStepperProps = {
  spaceId: string;
  selectedDate: Date;
  previousDate: Date;
  nextDate: Date;
  today: Date;
} & ({ view: "day" } | { view: "timeline"; projectId: string });

/**
 * Previous / date picker / next / Today, shared by the Today page and the
 * Timeline. Both pages step one day at a time and keep their own route.
 */
export function DateStepper(props: DateStepperProps) {
  const { spaceId, selectedDate, previousDate, nextDate, today } = props;
  const navigate = useNavigate();
  const [calendarOpen, setCalendarOpen] = useState(false);

  const linkTo = (
    date: Date,
    className: string,
    children: ReactNode,
    label?: string,
  ) => {
    const dateParam = format(date, "yyyy-MM-dd");
    return props.view === "timeline" ? (
      <Link
        to="/spaces/$spaceId/timeline/$date"
        params={{ spaceId, date: dateParam }}
        search={{ projectId: props.projectId }}
        className={className}
        aria-label={label}
      >
        {children}
      </Link>
    ) : (
      <Link
        to="/spaces/$spaceId/dates/$date"
        params={{ spaceId, date: dateParam }}
        className={className}
        aria-label={label}
      >
        {children}
      </Link>
    );
  };

  const goTo = (date: Date) => {
    const dateParam = format(date, "yyyy-MM-dd");
    if (props.view === "timeline") {
      void navigate({
        to: "/spaces/$spaceId/timeline/$date",
        params: { spaceId, date: dateParam },
        search: { projectId: props.projectId },
      });
    } else {
      void navigate({
        to: "/spaces/$spaceId/dates/$date",
        params: { spaceId, date: dateParam },
      });
    }
  };

  const isOnToday = isSameDay(selectedDate, today);

  return (
    <div className="flex items-center gap-0.5">
      {linkTo(
        previousDate,
        stepClassName,
        <ChevronLeft className="size-4" />,
        "Previous day",
      )}
      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Choose date, ${format(selectedDate, "EEEE, MMMM d, yyyy")}`}
            className="hidden h-7 cursor-pointer items-center rounded-md px-2 text-[13px] tabular-nums text-content-tinted hover:bg-surface-elevated hover:text-content sm:flex"
          >
            {format(
              selectedDate,
              selectedDate.getFullYear() === today.getFullYear()
                ? "MMM d"
                : "MMM d, yyyy",
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={(date) => {
              if (!date) return;
              goTo(date);
              setCalendarOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {linkTo(
        nextDate,
        stepClassName,
        <ChevronRight className="size-4" />,
        "Next day",
      )}
      {linkTo(
        today,
        cn(
          "ml-1 flex h-11 sm:h-7 items-center rounded-md border border-border px-2.5 text-[13px] text-content-tinted hover:bg-surface-elevated hover:text-content",
          isOnToday && "text-content-tinted-2",
        ),
        "Today",
        "Jump to today",
      )}
    </div>
  );
}
