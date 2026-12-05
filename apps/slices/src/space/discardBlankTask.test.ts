import { describe, expect, it } from "vitest";
import { DB, execSync, selectSync, syncDispatch } from "@will-be-done/hyperdb";
import { BptreeInmemDriver } from "@will-be-done/hyperdb/drivers/inmemory";
import { dbIdTrait } from "../traits";
import { createItem as createChecklistItem } from "./checklistItems";
import { defaultTask, discardBlankTask, taskExists } from "./tasks";
import {
  checklistItemsTable,
  dailyEntriesTable,
  dailyListsTable,
  stashEntriesTable,
  tasksTable,
  type Task,
} from "./tables";

function createDB(task: Partial<Task>) {
  const db = new DB(new BptreeInmemDriver(), {
    traits: [dbIdTrait("space", "a0000000-0000-4000-8000-000000000001")],
  });
  execSync(
    db.loadTables([
      tasksTable,
      checklistItemsTable,
      dailyListsTable,
      dailyEntriesTable,
      stashEntriesTable,
    ]),
  );
  execSync(
    db.insert(tasksTable, [{ ...defaultTask, id: "t1", title: "", ...task }]),
  );
  return db;
}

const discard = (db: DB) => syncDispatch(db, discardBlankTask({ id: "t1" }));
const exists = (db: DB) =>
  selectSync(db, { selector: taskExists, args: { id: "t1" } });

describe("discardBlankTask", () => {
  it("deletes a task with no title, notes or checklist", () => {
    const db = createDB({ title: "  " });

    expect(discard(db)).toBe(true);
    expect(exists(db)).toBe(false);
  });

  it("keeps a task that has a title", () => {
    const db = createDB({ title: "Buy milk" });

    expect(discard(db)).toBe(false);
    expect(exists(db)).toBe(true);
  });

  it("keeps an untitled task that has notes", () => {
    const db = createDB({ content: "Call before noon" });

    expect(discard(db)).toBe(false);
    expect(exists(db)).toBe(true);
  });

  it("keeps an untitled task that has checklist items", () => {
    const db = createDB({});
    syncDispatch(
      db,
      createChecklistItem({
        item: {
          id: "c1",
          parentId: "t1",
          parentType: "task",
          content: "Step",
        },
      }),
    );

    expect(discard(db)).toBe(false);
    expect(exists(db)).toBe(true);
  });

  it("does nothing for a missing task", () => {
    const db = createDB({});

    expect(syncDispatch(db, discardBlankTask({ id: "nope" }))).toBe(false);
  });
});
