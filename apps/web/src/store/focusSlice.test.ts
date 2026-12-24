import { expect, it, vi } from "vitest";
import { buildFocusKey, useFocusStore } from "./focusSlice";

it("ignores a row that disappeared before it could be focused", () => {
  vi.useFakeTimers();
  vi.stubGlobal("document", { querySelectorAll: () => [] });

  useFocusStore.getState().focusByKey(buildFocusKey("gone", "task"));

  expect(() => vi.runAllTimers()).not.toThrow();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
