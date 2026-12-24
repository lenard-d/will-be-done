import { format, isThisYear } from "date-fns";

/** Short timestamp for a detail row; the year shows only for past years. */
export function formatDetailTime(timestamp: number) {
  const date = new Date(timestamp);
  return format(date, isThisYear(date) ? "MMM d, h:mm a" : "MMM d, yyyy");
}
