import { describe, expect, it } from "vitest";
import { placeBeside } from "./placeBeside.ts";

const card = { width: 300, height: 400 };
const viewport = { width: 1280, height: 800 };

describe("placeBeside", () => {
  it("opens to the right of a task in a left column", () => {
    expect(
      placeBeside(
        { top: 120, bottom: 180, left: 260, right: 500 },
        card,
        viewport,
      ),
    ).toEqual({ top: 120, left: 508 });
  });

  it("opens to the left when the right side has no room", () => {
    expect(
      placeBeside(
        { top: 120, bottom: 180, left: 900, right: 1140 },
        card,
        viewport,
      ),
    ).toEqual({ top: 120, left: 592 });
  });

  it("opens below a wide task instead of covering the sidebar", () => {
    expect(
      placeBeside(
        { top: 120, bottom: 180, left: 460, right: 1076 },
        card,
        viewport,
        256,
      ),
    ).toEqual({ top: 188, left: 460 });
  });

  it("opens above a wide task near the bottom of the window", () => {
    expect(
      placeBeside(
        { top: 600, bottom: 660, left: 460, right: 1076 },
        card,
        viewport,
        256,
      ),
    ).toEqual({ top: 192, left: 460 });
  });

  it("moves up so a task near the bottom keeps the card on screen", () => {
    expect(
      placeBeside(
        { top: 700, bottom: 760, left: 260, right: 500 },
        card,
        viewport,
      ).top,
    ).toBe(392);
  });
});
