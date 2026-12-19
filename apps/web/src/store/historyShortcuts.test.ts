import { describe, expect, it } from "vitest";
import { isRedoShortcut, isUndoShortcut } from "./historyShortcuts";

const press = (key: string, modifiers: Partial<KeyboardEvent> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...modifiers,
});

describe("history shortcuts", () => {
  it("follows the typed key, not the physical Z position", () => {
    expect(isUndoShortcut(press("z", { metaKey: true }))).toBe(true);
    expect(isUndoShortcut(press("y", { metaKey: true }))).toBe(false);
    expect(isRedoShortcut(press("Z", { ctrlKey: true, shiftKey: true }))).toBe(
      true,
    );
  });

  it("keeps U and Ctrl+R", () => {
    expect(isUndoShortcut(press("u"))).toBe(true);
    expect(isUndoShortcut(press("u", { shiftKey: true }))).toBe(false);
    expect(isRedoShortcut(press("r", { ctrlKey: true }))).toBe(true);
    expect(isRedoShortcut(press("r", { metaKey: true }))).toBe(false);
  });
});
