import { describe, expect, test } from "bun:test";
import {
  parseNote,
  planNoteSync,
  type KnownTask,
  type NoteLink,
} from "./note-plan";

const writtenAt = new Date(2026, 11, 30, 9);
const hour = 60 * 60 * 1000;

/** Runs the note again and again against tasks in memory. */
function simulate() {
  const tasks = new Map<string, KnownTask & { when?: string }>();
  let links: NoteLink[] = [];
  let count = 0;

  const run = (note: string, now = writtenAt) => {
    const plan = planNoteSync({
      items: parseNote(note).items,
      links,
      tasks,
      inboxTasks: [...tasks.values()].filter((task) => task.state === "todo"),
      writtenAt: now,
      now,
      newId: () => `task-${++count}`,
    });
    for (const { taskId, entry } of [...plan.create, ...plan.change]) {
      const { title, ...when } = entry;
      const old = tasks.get(taskId);
      tasks.set(taskId, {
        id: taskId,
        state: old?.state ?? "todo",
        title,
        when: Object.values(when).join(" ") || old?.when,
      });
    }
    for (const { taskId } of plan.finish) tasks.get(taskId)!.state = "done";
    for (const { taskId } of plan.reopen) tasks.get(taskId)!.state = "todo";
    links = plan.links;
    const { create, change, finish, reopen } = plan;
    return [create, change, finish, reopen].map((list) => list.length);
  };
  const titles = () =>
    [...tasks.values()].map((task) => `${task.state} ${task.title}`);
  return { run, titles, tasks };
}

const nothing = [0, 0, 0, 0];

describe("parseNote", () => {
  test("reads only top-level boxes and finds the byte of each mark", () => {
    const note =
      "\uFEFF# Übersicht\r\n- [ ] Büro\r\n  - [ ] Teil\r\n- just text\r\n" +
      "- [x] Alt\r\n- [-] Egal\r\n- [ ]\r\n```\r\n- [ ] code\r\n```\r\n* [ ] Ende";
    const { items, indented } = parseNote(note);
    expect(items.map(({ text, open }) => [text, open])).toEqual([
      ["Büro", true],
      ["Alt", false],
      ["Ende", true],
    ]);
    expect(indented).toBe(1);
    const bytes = Buffer.from(note);
    for (const mark of items.flatMap((item) => item.openMarks)) {
      expect(bytes.subarray(mark - 1, mark + 2).toString()).toBe("[ ]");
    }
  });

  test("equal lines are one item that is open until all are ticked", () => {
    expect(parseNote("- [x] Milk\n- [ ] Milk").items).toMatchObject([
      { text: "Milk", open: true },
    ]);
    expect(parseNote("- [x] Milk\n- [x] Milk").items).toMatchObject([
      { text: "Milk", open: false },
    ]);
  });
});

describe("planNoteSync", () => {
  test("reads day, time and length, and a second run changes nothing", () => {
    const { run, titles, tasks } = simulate();
    const note = "- [ ] Sheet 9 tomorrow 14:00 90m\n- [x] Old\n- [ ] Milk";
    expect(run(note)).toEqual([2, 0, 0, 0]);
    expect(titles()).toEqual(["todo Sheet 9", "todo Milk"]);
    expect(tasks.get("task-1")?.when).toBe("90 14:00 2026-12-31");
    expect(run(note)).toEqual(nothing);
    expect(run(note.replaceAll("\n", "\r\n"))).toEqual(nothing);
  });

  test("a changed line changes its task", () => {
    const { run, titles } = simulate();
    run("- [ ] Milk\n- [ ] Call Anna\n- [ ] Zahnarzt");
    run("- [ ] Milk and bread\n- [ ] Call Anne\n- [ ] Termin Zahnarzt machen");
    expect(titles()).toEqual([
      "todo Milk and bread",
      "todo Call Anne",
      "todo Termin Zahnarzt machen",
    ]);
  });

  test("a changed title keeps the day that an old 'tomorrow' meant", () => {
    const { run, tasks } = simulate();
    run("- [ ] Sheet 9 tomorrow");
    const later = new Date(2027, 0, 5);
    run("- [ ] Sheet 9 and 10 tomorrow", later);
    expect(tasks.get("task-1")).toMatchObject({
      title: "Sheet 9 and 10",
      when: "2026-12-31",
    });
    run("- [ ] Sheet 9 and 10 today", later);
    expect(tasks.get("task-1")?.when).toBe("2027-01-05");
  });

  test("another text at the place of a deleted line is a new task", () => {
    const { run, titles } = simulate();
    run("- [ ] Milk\n- [ ] Call the landlord");
    run("- [ ] Milk\n- [ ] Exercise sheet 9");
    expect(titles()).toEqual([
      "todo Milk",
      "todo Call the landlord",
      "todo Exercise sheet 9",
    ]);
  });

  test("lines that disappear or move change nothing", () => {
    const { run, titles } = simulate();
    run("- [ ] Milk\n- [ ] Rent\n- [ ] Dentist");
    expect(run("- [ ] Dentist")).toEqual(nothing);
    expect(run("no list any more")).toEqual(nothing);
    expect(run("- [ ] Dentist\n- [ ] Rent\n- [ ] Milk")).toEqual(nothing);
    expect(titles()).toHaveLength(3);
  });

  test("a cut line heals when the rest arrives", () => {
    const { run, titles } = simulate();
    run("- [ ] Milk\n- [ ] Call the landl");
    run("- [ ] Milk\n- [ ] Call the landlord about the heating");
    expect(titles()).toEqual([
      "todo Milk",
      "todo Call the landlord about the heating",
    ]);
  });

  test("ticks and unticks, but never reverts the app", () => {
    const { run, titles, tasks } = simulate();
    run("- [ ] Milk");
    expect(run("- [x] Milk")).toEqual([0, 0, 1, 0]);
    // Opened again in the app: the old tick in the note does not count twice.
    tasks.get("task-1")!.state = "todo";
    expect(run("- [x] Milk")).toEqual(nothing);
    tasks.get("task-1")!.state = "done";
    expect(run("- [ ] Milk")).toEqual([0, 0, 0, 1]);
    // Finished in the app: the open box does not open the task.
    tasks.get("task-1")!.state = "done";
    expect(run("- [ ] Milk")).toEqual(nothing);
    expect(titles()).toEqual(["done Milk"]);
  });

  test("a line can change and be ticked in one edit", () => {
    const { run, titles } = simulate();
    run("- [ ] Milk");
    expect(run("- [x] Milk and bread")).toEqual([0, 1, 1, 0]);
    expect(titles()).toEqual(["done Milk and bread"]);
  });

  test("a task deleted in the app does not come back", () => {
    const { run, tasks } = simulate();
    run("- [ ] Milk");
    tasks.clear();
    expect(run("- [ ] Milk")).toEqual(nothing);
    expect(run("- [ ] Milk and bread")).toEqual(nothing);
    expect(run("- [x] Milk and bread")).toEqual(nothing);
  });

  test("the same text long after its task was finished is a new task", () => {
    const { run, titles } = simulate();
    run("- [ ] Milk\n- [ ] Rent");
    run("- [x] Milk\n- [ ] Rent");
    run("- [ ] Rent");
    const soon = new Date(writtenAt.getTime() + hour / 2);
    const later = new Date(writtenAt.getTime() + 48 * hour);
    expect(run("- [x] Milk\n- [ ] Rent", soon)).toEqual(nothing);
    run("- [ ] Rent", soon);
    expect(run("- [ ] Milk\n- [ ] Rent", later)).toEqual([1, 0, 0, 0]);
    expect(titles()).toEqual(["done Milk", "todo Rent", "todo Milk"]);
  });

  test("a lost link finds the open Inbox task with the same title", () => {
    const task = { id: "known", title: "Read a\\_b", state: "todo" as const };
    const plan = planNoteSync({
      items: parseNote("- [ ] Read a_b tomorrow").items,
      links: [],
      tasks: new Map(),
      inboxTasks: [task],
      writtenAt,
      now: writtenAt,
      newId: () => "new",
    });
    expect(plan.create).toEqual([]);
    expect(plan.links).toMatchObject([{ taskId: "known", open: true }]);
  });
});
