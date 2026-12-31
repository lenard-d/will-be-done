import { describe, expect, it } from "vitest";
import { DB, execSync, selectSync, syncDispatch } from "@will-be-done/hyperdb";
import { BptreeInmemDriver } from "@will-be-done/hyperdb/drivers/inmemory";
import { dbIdTrait } from "../traits";
import {
  dailyEntryByTaskId,
  dailyEntryChildrenIds,
  scheduleTask,
} from "./dailyEntries";
import { dailyListByDate } from "./dailyLists";
import { applyQuickEntry } from "./quickEntry";
import { registeredSpaceSyncableTables } from "./syncMap";
import { createTask, taskById } from "./tasks";

const today = "2026-12-30";
const tomorrow = "2026-12-31";

function createPlannedTasks(ids: string[]) {
  const db = new DB(new BptreeInmemDriver(), {
    traits: [dbIdTrait("space", "a0000000-0000-4000-8000-000000000001")],
  });
  execSync(db.loadTables(registeredSpaceSyncableTables));
  for (const id of ids) {
    syncDispatch(
      db,
      createTask({
        task: { id, title: id, orderToken: "a0", projectSectionId: "s1" },
      }),
    );
    syncDispatch(
      db,
      scheduleTask({ taskId: id, date: today, position: "append" }),
    );
  }
  return db;
}

const idsOn = (db: DB, date: string) => {
  const list = selectSync(db, { selector: dailyListByDate, args: { date } });
  return list
    ? selectSync(db, {
        selector: dailyEntryChildrenIds,
        args: { dailyListId: list.id },
      })
    : [];
};
const taskIn = (db: DB, id: string) =>
  selectSync(db, { selector: taskById, args: { id } });
const timeOf = (db: DB, taskId: string) =>
  selectSync(db, { selector: dailyEntryByTaskId, args: { taskId } })?.time;

describe("applyQuickEntry", () => {
  it("moves the task to the end of another day with its time and length", () => {
    const db = createPlannedTasks(["a", "b"]);
    syncDispatch(
      db,
      scheduleTask({ taskId: "b", date: tomorrow, position: "append" }),
    );
    syncDispatch(
      db,
      applyQuickEntry({
        taskId: "a",
        title: "Sheet 9",
        date: tomorrow,
        time: "14:00",
        durationMinutes: 90,
      }),
    );

    expect(taskIn(db, "a")).toMatchObject({
      title: "Sheet 9",
      durationMinutes: 90,
    });
    expect(timeOf(db, "a")).toBe("14:00");
    expect(idsOn(db, today)).toEqual([]);
    expect(idsOn(db, tomorrow)).toEqual(["b", "a"]);
  });

  it("keeps the place in the list when the day does not change", () => {
    const db = createPlannedTasks(["a", "b"]);
    syncDispatch(
      db,
      applyQuickEntry({ taskId: "a", title: "A", date: today, time: "09:00" }),
    );

    expect(idsOn(db, today)).toEqual(["a", "b"]);
    expect(timeOf(db, "a")).toBe("09:00");
  });

  it("changes neither day nor time for a length alone", () => {
    const db = createPlannedTasks(["a"]);
    syncDispatch(
      db,
      applyQuickEntry({ taskId: "a", title: "A", durationMinutes: 30 }),
    );

    expect(idsOn(db, today)).toEqual(["a"]);
    expect(timeOf(db, "a")).toBeUndefined();
    expect(taskIn(db, "a")?.durationMinutes).toBe(30);
  });
});
