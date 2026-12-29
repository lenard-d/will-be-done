import { describe, expect, it } from "vitest";
import {
  DB,
  execSync,
  selectSync,
  SubscribableDB,
  syncDispatch,
} from "@will-be-done/hyperdb";
import { BptreeInmemDriver } from "@will-be-done/hyperdb/drivers/inmemory";
import { dbIdTrait } from "../traits";
import {
  dailyEntryDateOfTask,
  datedEntriesByDates,
  removeFromDailyList,
  scheduleTask,
  setDailyEntryTime,
} from "./dailyEntries";
import { earlierOpenTasks, moveOpenTasksToDay } from "./earlierTasks";
import { registeredSpaceSyncableTables } from "./syncMap";
import {
  dailyTaskCountsTable,
  projectSectionsTable,
  projectSectionTaskStatsTable,
  projectsTable,
  scheduledTodoTasksTable,
  tasksTable,
  type Task,
} from "./tables";
import { defaultTask, toggleTaskState } from "./tasks";
import { installProjectTaskStatsHooks } from "./taskStats";
import { getDMY } from "./utils";

const today = "2026-03-10";

function createDB(plan: Record<string, string>, tasks: Partial<Task>[] = []) {
  const db = new SubscribableDB(
    new DB(new BptreeInmemDriver(), {
      traits: [dbIdTrait("space", "a0000000-0000-4000-8000-000000000001")],
    }),
  );
  execSync(
    db.loadTables([
      ...registeredSpaceSyncableTables,
      dailyTaskCountsTable,
      projectSectionTaskStatsTable,
      scheduledTodoTasksTable,
    ]),
  );
  installProjectTaskStatsHooks(db);
  execSync(
    db.insert(projectsTable, [
      {
        type: "project",
        id: "p1",
        title: "Home",
        icon: "",
        isInbox: false,
        orderToken: "a0",
        createdAt: 0,
      },
    ]),
  );
  execSync(
    db.insert(projectSectionsTable, [
      {
        type: "projectSection",
        id: "s1",
        title: "Week",
        projectId: "p1",
        orderToken: "a0",
        createdAt: 0,
      },
    ]),
  );
  const overrides = new Map(tasks.map((task) => [task.id, task]));
  execSync(
    db.insert(
      tasksTable,
      Object.keys(plan).map((id) => ({
        ...defaultTask,
        title: id,
        projectSectionId: "s1",
        ...overrides.get(id),
        id,
      })),
    ),
  );
  for (const [taskId, date] of Object.entries(plan)) {
    syncDispatch(db, scheduleTask({ taskId, date, position: "append" }));
  }
  return db;
}

const read = (db: SubscribableDB) => {
  const { tasks, replacedRepeats } = selectSync(db, {
    selector: earlierOpenTasks,
    args: { today },
  });
  return { ids: tasks.map(({ item }) => item.id), replacedRepeats };
};
const dayOf = (db: SubscribableDB, taskId: string) => {
  const date = selectSync(db, {
    selector: dailyEntryDateOfTask,
    args: { taskId },
  });
  return date && getDMY(date);
};

describe("earlierOpenTasks", () => {
  it("lists open tasks of past days, newest day first", () => {
    const db = createDB({
      old: "2026-02-01",
      yesterday1: "2026-03-09",
      yesterday2: "2026-03-09",
      done: "2026-03-08",
      today: today,
      tomorrow: "2026-03-11",
    });
    syncDispatch(db, toggleTaskState({ taskId: "done" }));

    expect(read(db)).toEqual({
      ids: ["yesterday1", "yesterday2", "old"],
      replacedRepeats: 0,
    });
  });

  it("lists a missed repeating task once, and not when today has a copy", () => {
    const db = createDB(
      {
        laundry1: "2026-03-07",
        laundry2: "2026-03-08",
        standup1: "2026-03-08",
        standup2: "2026-03-09",
        standup3: today,
      },
      [
        { id: "laundry1", templateId: "laundry" },
        { id: "laundry2", templateId: "laundry" },
        { id: "standup1", templateId: "standup" },
        { id: "standup2", templateId: "standup" },
        { id: "standup3", templateId: "standup" },
      ],
    );

    expect(read(db)).toEqual({ ids: ["laundry2"], replacedRepeats: 3 });
  });
});

it("goes by the date, not by the midnight of the time zone it was planned in", () => {
  const home = process.env.TZ;
  try {
    process.env.TZ = "Europe/Berlin";
    const db = createDB({ yesterday: "2026-03-09", today });
    process.env.TZ = "America/New_York";
    expect(read(db).ids).toEqual(["yesterday"]);
  } finally {
    if (home === undefined) delete process.env.TZ;
    else process.env.TZ = home;
  }
});

describe("moveOpenTasksToDay", () => {
  it("moves the open tasks and leaves a task finished elsewhere on its day", () => {
    const db = createDB({
      a: "2026-03-08",
      b: "2026-03-09",
      finished: "2026-03-09",
    });
    syncDispatch(db, toggleTaskState({ taskId: "finished" }));

    syncDispatch(
      db,
      moveOpenTasksToDay({
        taskIds: ["b", "finished", "a", "deleted"],
        date: today,
      }),
    );

    expect(read(db).ids).toEqual([]);
    expect(dayOf(db, "a")).toBe(today);
    expect(dayOf(db, "b")).toBe(today);
    expect(dayOf(db, "finished")).toBe("2026-03-09");
  });

  it("appends to the day in the given order and keeps the times", () => {
    const db = createDB({
      planned: today,
      a: "2026-03-08",
      b: "2026-03-09",
    });
    syncDispatch(db, setDailyEntryTime({ taskId: "a", time: "14:00" }));

    syncDispatch(db, moveOpenTasksToDay({ taskIds: ["b", "a"], date: today }));

    const entries = selectSync(db, {
      selector: datedEntriesByDates,
      args: { dates: [today] },
    }).map(({ entry }) => [entry.taskId, entry.time]);
    expect(entries).toEqual([
      ["planned", undefined],
      ["b", undefined],
      ["a", "14:00"],
    ]);
  });

  it("leaves a task unscheduled that another device removed from its day", () => {
    const db = createDB({ a: "2026-03-08", removed: "2026-03-09" });
    syncDispatch(db, removeFromDailyList({ taskId: "removed" }));

    syncDispatch(
      db,
      moveOpenTasksToDay({ taskIds: ["removed", "a"], date: today }),
    );

    expect(dayOf(db, "a")).toBe(today);
    expect(
      selectSync(db, {
        selector: dailyEntryDateOfTask,
        args: { taskId: "removed" },
      }),
    ).toBeUndefined();
  });
});

it("keeps a later plan made after the earlier list was read", () => {
  const db = createDB({ trip: "2026-03-08" });
  const taskIds = read(db).ids;
  syncDispatch(
    db,
    scheduleTask({ taskId: "trip", date: "2026-03-11", position: "append" }),
  );
  syncDispatch(db, moveOpenTasksToDay({ taskIds, date: today }));
  expect(dayOf(db, "trip")).toBe("2026-03-11");
});

it("does not move another repeat when today's copy arrived", () => {
  const db = createDB({ first: "2026-03-08", next: "2026-03-11" }, [
    { id: "first", templateId: "daily" },
    { id: "next", templateId: "daily" },
  ]);
  const taskIds = read(db).ids;
  syncDispatch(
    db,
    scheduleTask({ taskId: "next", date: today, position: "append" }),
  );
  syncDispatch(db, moveOpenTasksToDay({ taskIds, date: today }));
  expect(dayOf(db, "first")).toBe("2026-03-08");
});
