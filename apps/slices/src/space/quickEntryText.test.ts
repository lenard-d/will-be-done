import { describe, expect, it } from "vitest";
import { parseQuickEntry } from "./quickEntryText";

// A Wednesday, late in the year, so short dates cross into the next year.
const now = new Date(2026, 11, 30, 22, 15);
const read = (text: string) => parseQuickEntry(text, now);
const part = (text: string) => {
  const entry = read(`Sheet ${text}`);
  if (!entry) return undefined;
  const { title, ...rest } = entry;
  expect(title).toBe("Sheet");
  return rest;
};

describe("quick entry", () => {
  it("reads day, time and length in any order and language", () => {
    const expected = {
      title: "Sheet 9",
      date: "2026-12-31",
      time: "14:00",
      durationMinutes: 90,
    };
    for (const text of [
      "Sheet 9 tomorrow 14:00 90m",
      "Sheet 9 morgen 14 Uhr 1,5h",
      "Sheet 9 90 min tomorrow at 2pm",
      "Sheet 9, morgen, um 14:00, für 1 Std 30 Min",
      "Sheet 9 on Thursday 2 pm for 1h 30m",
      "Sheet 9 am Do 14.00 Uhr 1h30",
    ]) {
      expect(read(text), text).toEqual(expected);
    }
  });

  it.each([
    ["today", "2026-12-30"],
    ["heute", "2026-12-30"],
    ["übermorgen", "2027-01-01"],
    ["Mo", "2027-01-04"],
    ["Fri", "2027-01-01"],
    ["samstag", "2027-01-02"],
    // Today is a Wednesday.
    ["Mi", "2027-01-06"],
    ["30.12.", "2026-12-30"],
    ["3.1.", "2027-01-03"],
    ["03.01.2027", "2027-01-03"],
    ["2027-02-01", "2027-02-01"],
  ])("reads the day %s", (text, date) => {
    expect(part(text)).toEqual({ date });
  });

  it.each([
    ["9:30", "09:30"],
    ["12am", "00:00"],
    ["12:15 pm", "12:15"],
    ["8 Uhr", "08:00"],
  ])("reads the time %s", (text, time) => {
    expect(part(text)).toEqual({ time });
  });

  it.each([
    ["2h", 120],
    ["1.5h", 90],
    ["2 Stunden", 120],
    ["1 hour", 60],
    ["45 Minuten", 45],
  ])("reads the length %s", (text, durationMinutes) => {
    expect(part(text)).toEqual({ durationMinutes });
  });

  it.each([
    "Sheet 9",
    // Only the end of the title counts.
    "Tomorrow never dies again",
    "Plan 2h talk",
    // Normal words that look like a day.
    "Guten Morgen",
    "Things to Do",
    "Do it like so",
    // Another meaning than one planned day.
    "Hand in by Friday",
    "Abgabe bis Fr",
    "Water plants every Monday",
    "Meeting 14:00 - 15:00",
    "Exam and Mo",
    "Trip Mo Di",
    "Aufstehen heute morgen",
    // Not a date, time or length.
    "Release 3.1",
    "Swim 200 m",
    "Party 31.2.",
    "Report 2025-12-31",
    "Call 25:00",
    "Call 13pm",
    "Sleep 0m",
    "Sleep 999h",
    // Nothing would be left for the title.
    "tomorrow",
    "morgen 14:00 2h",
    "für 2h",
    "",
  ])("leaves %j as text", (text) => {
    expect(read(text)).toBeUndefined();
  });

  it("keeps the rest of the title as typed", () => {
    expect(read("  Read *a_b*\nand  more  today")?.title).toBe(
      "Read *a_b*\nand  more",
    );
  });
});
