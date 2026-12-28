import { addDays, addYears, isValid, startOfDay } from "date-fns";
import {
  getDMY,
  isValidTaskTime,
  maxTaskDurationMinutes,
} from "@will-be-done/slices/space";

/** What the end of a typed title says about its day, time and length. */
export type QuickEntry = {
  title: string;
  /** "yyyy-MM-dd" */
  date?: string;
  /** "HH:mm" */
  time?: string;
  durationMinutes?: number;
};

type Kind = "date" | "time" | "durationMinutes";
type Match = Partial<Omit<QuickEntry, "title">>;

const dayOffsets = new Map([
  ["today", 0],
  ["heute", 0],
  ["tomorrow", 1],
  ["morgen", 1],
  ["übermorgen", 2],
  ["uebermorgen", 2],
]);

// Index is the weekday number of Date#getDay. The short forms count only with
// a capital first letter, because "so", "do" and "sat" are normal words.
const weekdayNames = [
  ["sunday", "sonntag"],
  ["monday", "montag"],
  ["tuesday", "dienstag"],
  ["wednesday", "mittwoch"],
  ["thursday", "donnerstag"],
  ["friday", "freitag"],
  ["saturday", "samstag", "sonnabend"],
];
const shortWeekdayNames = [
  ["Sun", "So"],
  ["Mon", "Mo"],
  ["Tue", "Di"],
  ["Wed", "Mi"],
  ["Thu", "Do"],
  ["Fri", "Fr"],
  ["Sat", "Sa"],
];

/** Words that belong to a recognised part: "at 14:00", "für 2h". */
const connectors: Record<Kind, readonly string[]> = {
  date: ["on", "am"],
  time: ["at", "um"],
  durationMinutes: ["for", "für", "fuer"],
};

// These words give the part another meaning: a deadline ("by Friday"), a
// repetition ("every Monday"), a range ("14:00 - 15:00"), or plain text ("to
// Do"). A plan for one day would be wrong, so the text stays as it is.
const blockers = new Set(
  (
    "by until till before after since from every each next last this in to and or " +
    "bis vor nach seit ab von jeden jede jedes nächsten nächste nächster " +
    "letzten letzte letzter diesen dieser und oder - – — + / &"
  ).split(" "),
);

const maxWordsInMatch = 4;

function readDate(text: string, today: Date): string | undefined {
  // "Morgen" with a capital letter is the noun in "Guten Morgen".
  const offset =
    text === "Morgen" ? undefined : dayOffsets.get(text.toLowerCase());
  if (offset !== undefined) return getDMY(addDays(today, offset));

  let weekday = weekdayNames.findIndex((names) =>
    names.includes(text.toLowerCase()),
  );
  if (weekday === -1) {
    weekday = shortWeekdayNames.findIndex((names) =>
      names.includes(text.replace(/\.$/, "")),
    );
  }
  if (weekday !== -1) {
    // The weekday of today means the one in a week: for today, type "today".
    return getDMY(addDays(today, (weekday - today.getDay() + 7) % 7 || 7));
  }

  const iso = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text);
  const german = /^(\d\d?)\.(\d\d?)\.(\d{4}|\d\d)?$/.exec(text);
  const [year, month, day] = iso
    ? [iso[1], iso[2], iso[3]]
    : german
      ? [german[3], german[2], german[1]]
      : [];
  if (month === undefined || day === undefined) return undefined;

  const dateIn = (fullYear: number) => {
    const date = new Date(fullYear, Number(month) - 1, Number(day));
    // 31.2. rolls over into March, so it is not a date.
    return isValid(date) &&
      date.getMonth() === Number(month) - 1 &&
      date >= today
      ? getDMY(date)
      : undefined;
  };
  // A past date stays text: the task would leave the page for an old day.
  if (year) return dateIn(Number(year.length === 2 ? `20${year}` : year));
  return (
    dateIn(today.getFullYear()) ?? dateIn(addYears(today, 1).getFullYear())
  );
}

function readTime(text: string): string | undefined {
  const twelveHour = /^(\d\d?)(?::(\d\d))? ?([ap])\.?m\.?$/i.exec(text);
  const twentyFourHour =
    /^(\d\d?):(\d\d)(?: ?uhr)?$/i.exec(text) ??
    /^(\d\d?)(?:\.(\d\d))? ?uhr$/i.exec(text);
  const match = twelveHour ?? twentyFourHour;
  if (!match) return undefined;

  let hour = Number(match[1]);
  if (twelveHour) {
    if (hour < 1 || hour > 12) return undefined;
    hour = (hour % 12) + (twelveHour[3].toLowerCase() === "p" ? 12 : 0);
  }
  const time = `${String(hour).padStart(2, "0")}:${match[2] ?? "00"}`;
  return isValidTaskTime(time) ? time : undefined;
}

const hourUnit = "(?:h|hrs?|hours?|std\\.?|stunden?)";
const minuteUnit = "(?:min\\.?|mins|minutes?|minuten?)";
const hoursPattern = new RegExp(`^(\\d+(?:[.,]\\d+)?) ?${hourUnit}$`, "i");
// "200 m" is a distance, so the short unit must touch its number.
const minutesPattern = new RegExp(`^(\\d+)(?:m| ?${minuteUnit})$`, "i");
const bothPattern = new RegExp(
  `^(\\d+) ?${hourUnit} ?(\\d\\d?)(?:m| ?${minuteUnit})?$`,
  "i",
);

function readDuration(text: string): number | undefined {
  const both = bothPattern.exec(text);
  const hours = hoursPattern.exec(text);
  const minutes = minutesPattern.exec(text);
  let total: number;
  if (both) {
    if (Number(both[2]) > 59) return undefined;
    total = Number(both[1]) * 60 + Number(both[2]);
  } else if (hours) {
    total = Math.round(Number(hours[1].replace(",", ".")) * 60);
  } else if (minutes) {
    total = Number(minutes[1]);
  } else {
    return undefined;
  }
  return total >= 1 && total <= maxTaskDurationMinutes ? total : undefined;
}

function readPart(text: string, today: Date): Match | undefined {
  const date = readDate(text, today);
  if (date !== undefined) return { date };
  const time = readTime(text);
  if (time !== undefined) return { time };
  const durationMinutes = readDuration(text);
  if (durationMinutes !== undefined) return { durationMinutes };
  return undefined;
}

/**
 * Reads a day, a time and a length from the end of a title, in any order:
 * "Sheet 9 tomorrow 14:00 90m". German and English words can be mixed.
 *
 * Returns undefined when nothing is recognised, and also when the meaning is
 * not clear: two days, a range, a deadline, or nothing left for the title.
 */
export function parseQuickEntry(
  text: string,
  now: Date,
): QuickEntry | undefined {
  const today = startOfDay(now);
  const words = [...text.matchAll(/\S+/g)].map((match) => ({
    // Commas may separate the parts: "Sheet 9, tomorrow, 14:00".
    text: match[0].replace(/,$/, ""),
    start: match.index,
  }));

  const found: Match = {};
  let end = words.length;

  const matchBeforeEnd = () => {
    // Longest first, so "1h 30m" is one length and not only "30m".
    for (let size = Math.min(maxWordsInMatch, end); size > 0; size--) {
      const start = end - size;
      const part = readPart(
        words
          .slice(start, end)
          .map((word) => word.text)
          .join(" "),
        today,
      );
      if (part) return { start, part };
    }
    return undefined;
  };

  for (let match = matchBeforeEnd(); match; match = matchBeforeEnd()) {
    const { start, part } = match;
    const kind = Object.keys(part)[0] as Kind;
    if (kind in found) return undefined;

    Object.assign(found, part);
    end = start;
    const previous = words[end - 1]?.text.toLowerCase();
    if (previous === undefined) return undefined;
    if (blockers.has(previous)) return undefined;
    if (connectors[kind].includes(previous)) end -= 1;
  }

  if (end === words.length || end === 0) return undefined;
  const title = text.slice(0, words[end].start).trim().replace(/,$/, "");
  return title === "" ? undefined : { title, ...found };
}
