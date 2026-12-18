import { describe, expect, it } from "vitest";
import { placeBeside } from "./placeBeside.ts";

const card = { width: 300, height: 400 };
const viewport = { width: 1280, height: 800 };

describe("placeBeside", () => {
  it("opens to the right of a task in a left column", () => {
    expect(
      placeBeside({ top: 120, left: 260, right: 500 }, card, viewport),
    ).toEqual({ top: 120, left: 508 });
  });

  it("opens to the left when the right side has no room", () => {
    expect(
      placeBeside({ top: 120, left: 900, right: 1140 }, card, viewport),
    ).toEqual({ top: 120, left: 592 });
  });

  it("covers the task when neither side has room", () => {
    expect(
      placeBeside({ top: 120, left: 20, right: 380 }, card, {
        width: 400,
        height: 800,
      }),
    ).toEqual({ top: 120, left: 20 });
  });

  it("moves up so a task near the bottom keeps the card on screen", () => {
    expect(
      placeBeside({ top: 700, left: 260, right: 500 }, card, viewport).top,
    ).toBe(392);
  });
});
