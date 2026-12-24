/**
 * Group order is the order people need them: places first (the palette
 * opens on "Go to Today"), then actions, projects, view toggles, settings.
 */
export const COMMAND_PALETTE_GROUPS = [
  { id: "navigation", label: "Go to" },
  { id: "actions", label: "Actions" },
  { id: "projects", label: "Projects" },
  { id: "views", label: "Views" },
  { id: "settings", label: "Settings" },
] as const;

export type CommandPaletteGroupId =
  (typeof COMMAND_PALETTE_GROUPS)[number]["id"];

export function isCommandPaletteShortcut(
  event: Pick<
    KeyboardEvent,
    "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
  >,
) {
  return (
    event.code === "KeyK" &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey
  );
}
