import { useCallback } from "react";
import { useDB } from "@will-be-done/hyperdb/react";
import { replayAndFocus } from "@/store/undo";

/** Undo and redo the space's last recorded change, then focus what changed. */
export function useHistoryReplay() {
  const db = useDB();
  const undoTaskCommand = useCallback(() => replayAndFocus(db, "undo"), [db]);
  const redoTaskCommand = useCallback(() => replayAndFocus(db, "redo"), [db]);
  return { undoTaskCommand, redoTaskCommand };
}
