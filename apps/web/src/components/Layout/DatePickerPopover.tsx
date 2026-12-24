import { useState, type ReactElement, type ReactNode } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import { Calendar } from "@/components/ui/calendar.tsx";

/** Calendar that opens from `trigger` and closes once a date is picked. */
export function DatePickerPopover({
  trigger,
  selectedDate,
  onSelect,
  align,
  sideOffset,
  footer,
}: {
  trigger: ReactElement;
  selectedDate: Date;
  onSelect: (date: Date) => void;
  align: "start" | "end";
  sideOffset?: number;
  /** Extra controls below the calendar; `close` dismisses the popover. */
  footer?: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        className="w-auto p-0"
        align={align}
        sideOffset={sideOffset}
      >
        <Calendar
          mode="single"
          defaultMonth={selectedDate}
          selected={selectedDate}
          onSelect={(date) => {
            if (!date) return;
            onSelect(date);
            setOpen(false);
          }}
        />
        {footer?.(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}
