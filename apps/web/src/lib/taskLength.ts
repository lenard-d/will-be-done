/** Lengths offered in the details. Agents and the API may store any minute. */
export const taskLengthChoices = [
  5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480,
];

/** "45 min", "2 h" or "1 h 30 min". */
export function formatTaskLength(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

type TaskWithLength = { durationMinutes?: number | null };

/** Total length of the tasks, and how many of them have no length. */
export function sumTaskLengths(tasks: readonly TaskWithLength[]) {
  let minutes = 0;
  let withoutLength = 0;
  for (const { durationMinutes } of tasks) {
    if (durationMinutes == null) withoutLength += 1;
    else minutes += durationMinutes;
  }
  return { minutes, withoutLength };
}
