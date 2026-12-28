import { describe, expect, it } from "vitest";
import { formatTaskLength, sumTaskLengths } from "./taskLength";

describe("task length", () => {
  it("formats minutes, whole hours and both", () => {
    expect([5, 60, 90, 1505].map(formatTaskLength)).toEqual([
      "5 min",
      "1 h",
      "1 h 30 min",
      "25 h 5 min",
    ]);
  });

  it("counts tasks without a length instead of treating them as free", () => {
    expect(
      sumTaskLengths([
        { durationMinutes: 90 },
        { durationMinutes: null },
        {},
        { durationMinutes: 45 },
      ]),
    ).toEqual({ minutes: 135, withoutLength: 2 });
  });
});
