import { useState } from "react";
import { getDMY } from "@will-be-done/slices/space";
import { parseQuickEntry, type QuickEntry } from "@/lib/quickEntry";

/**
 * Reads day, time and length from the title of a new task while it is typed.
 * Only an edit that starts with an empty title is read, so an existing title
 * never gets a new meaning.
 */
export function useQuickEntry({
  isEditing,
  text,
  today,
  plannedDay,
}: {
  /** False also for items that cannot be planned, such as templates. */
  isEditing: boolean;
  text: string;
  today: Date;
  /** Day the task is on now. A typed time without a day belongs to it. */
  plannedDay: Date | undefined;
}) {
  const [wasEditing, setWasEditing] = useState(false);
  const [isReading, setIsReading] = useState(false);
  if (isEditing !== wasEditing) {
    setWasEditing(isEditing);
    setIsReading(isEditing && text.trim() === "");
  }

  const parsed = isReading ? parseQuickEntry(text, today) : undefined;
  const entry: QuickEntry | undefined =
    parsed?.time !== undefined && parsed.date === undefined
      ? { ...parsed, date: getDMY(plannedDay ?? today) }
      : parsed;

  return { entry, keepAsText: () => setIsReading(false) };
}
