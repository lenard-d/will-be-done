import {
  asyncDispatch,
  execAsync,
  type SubscribableDB,
} from "@will-be-done/hyperdb";
import {
  UndoConflictError,
  undoMiddleware,
  withoutUndo,
  type UndoEvent,
  type UndoManager,
} from "@will-be-done/hyperdb/undo";
import {
  alignTextDocs,
  isAlignableTextTable,
  loadSpaceBackup,
  registeredSpaceSyncableTables,
} from "@will-be-done/slices/space";
import { toast } from "sonner";
import { buildFocusKey, type FocusKey, useFocusStore } from "./focusSlice";

type History = { manager: UndoManager; queue: Promise<void> };

// History is per tab and in memory only; reloading the page starts it empty.
const histories = new WeakMap<SubscribableDB, History>();

export const installUndo = (db: SubscribableDB) => {
  if (histories.has(db)) return;

  const manager = undoMiddleware(db, {
    tables: registeredSpaceSyncableTables,
    // Sync and cross-tab merges are other devices' edits, not this tab's.
    skip: (traits) => traits.some((trait) => trait.type === "skip-sync"),
    maxUndoLevels: 100,
    maxRedoLevels: 100,
  });
  histories.set(db, { manager, queue: Promise.resolve() });
};

// The manager rejects overlapping replays, and a replay can wait on reading
// rows from persistence, so key repeats run one by one.
const enqueue = <T,>(
  db: SubscribableDB,
  task: (manager: UndoManager) => T | Promise<T>,
): Promise<T | undefined> => {
  const history = histories.get(db);
  if (!history) return Promise.resolve(undefined);

  const result = history.queue
    .then(() => task(history.manager))
    .catch((error: unknown) => {
      console.error(error);
      return undefined;
    });
  history.queue = result.then(() => undefined);
  return result;
};

// Undo restores plain text but keeps each Yjs doc. Edit the docs forward to
// the restored text, so edits from other devices merge with it.
const alignReplayedTextDocs = async (db: SubscribableDB, event: UndoEvent) => {
  // Rows the step deleted are skipped by the action.
  const rows = event.changes.flatMap(({ table: { tableName }, id }) =>
    isAlignableTextTable(tableName) ? [{ table: tableName, id }] : [],
  );
  if (rows.length === 0) return;
  await withoutUndo(db, (scopedDb) =>
    asyncDispatch(scopedDb, alignTextDocs({ rows })),
  );
};

/** Resolves with the replayed step, or undefined when nothing was replayed. */
export const replayHistory = (db: SubscribableDB, direction: "undo" | "redo") =>
  enqueue(db, async (manager): Promise<UndoEvent | undefined> => {
    const undoing = direction === "undo";
    if (!(undoing ? manager.canUndo : manager.canRedo)) return undefined;

    let event: UndoEvent;
    try {
      event = await execAsync(undoing ? manager.undo() : manager.redo());
    } catch (error) {
      // Retrying would fail the same way, so skip the step instead of blocking
      // every step behind it. Besides a conflict, the database can reject the
      // step: a task has one daily entry, and another device may have added it.
      if (undoing) manager.dropUndo();
      else manager.dropRedo();
      if (!(error instanceof UndoConflictError)) console.error(error);
      toast(
        `Nothing was ${undoing ? "undone" : "redone"}: it was changed on another device or tab`,
      );
      return undefined;
    }

    // The step is already replayed, so a failure here must not report it as
    // failed.
    await alignReplayedTextDocs(db, event).catch(console.error);
    return event;
  });

const isRendered = (key: FocusKey) =>
  !!document.querySelector(`[data-focusable-key="${CSS.escape(key)}"]`);

// Focus the first replayed row on screen, so a restored item is visible.
export const replayAndFocus = async (
  db: SubscribableDB,
  direction: "undo" | "redo",
) => {
  const event = await replayHistory(db, direction);
  if (!event) return;

  const keys = event.changes.flatMap(({ id, before, after }) => {
    const type = (direction === "undo" ? before : after)?.type;
    return typeof type === "string" ? [buildFocusKey(id, type)] : [];
  });
  // Let the views render the replayed rows first.
  setTimeout(() => {
    const focus = useFocusStore.getState();
    const key = keys.find(isRendered);
    if (key) focus.focusByKey(key);
    else if (focus.focusItemKey && !isRendered(focus.focusItemKey)) {
      focus.resetFocus();
    }
  }, 0);
};

// Replacing the whole space is not undoable, and it invalidates every
// recorded step.
export const restoreSpaceBackup = async (
  db: SubscribableDB,
  backup: Parameters<typeof loadSpaceBackup>[0]["backup"],
) => {
  await withoutUndo(db, (scopedDb) =>
    asyncDispatch(scopedDb, loadSpaceBackup({ backup })),
  );
  await enqueue(db, (manager) => {
    manager.clearUndo();
    manager.clearRedo();
  });
};

/**
 * Changes whenever this tab records, undoes or redoes a step. A view that
 * offers "Undo" for its own change can compare it to hide the offer as soon
 * as undo would replay another step.
 */
export const undoRevision = (db: SubscribableDB) =>
  histories.get(db)?.manager.getRevision();

export const subscribeToUndo = (db: SubscribableDB, listener: () => void) =>
  histories.get(db)?.manager.subscribe(listener) ?? (() => undefined);
