type HistoryShortcut = Pick<
  KeyboardEvent,
  "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"
>;

// Match the typed key, not its physical position, so Cmd+Z follows the
// keyboard layout (on QWERTZ the Z key reports code KeyY).
export function isUndoShortcut(event: HistoryShortcut) {
  const key = event.key.toLowerCase();
  const noModifiers =
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  return (
    (key === "u" && noModifiers) ||
    (key === "z" &&
      (event.metaKey || event.ctrlKey) &&
      !event.shiftKey &&
      !event.altKey)
  );
}

export function isRedoShortcut(event: HistoryShortcut) {
  if (event.altKey) return false;
  const key = event.key.toLowerCase();
  return (
    (key === "r" && event.ctrlKey && !event.shiftKey) ||
    (key === "z" && (event.metaKey || event.ctrlKey) && event.shiftKey)
  );
}

// Text fields keep their own undo; other controls, such as a focused
// checkbox, pass Cmd/Ctrl history shortcuts to the app.
export function editsText(element: Element) {
  return (
    !!element.closest(
      "textarea, select, [role='textbox'], [role='combobox'], input:not([type='checkbox']):not([type='radio']):not([type='button']):not([type='submit'])",
    ) ||
    (element instanceof HTMLElement && element.isContentEditable)
  );
}
