import { expect, it } from "vitest";
import { formatTaskLength } from "./taskLength";

it("formats minutes, whole hours and both", () => {
  expect([5, 60, 90, 1505].map(formatTaskLength)).toEqual([
    "5 min",
    "1 h",
    "1 h 30 min",
    "25 h 5 min",
  ]);
});
