import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { asyncDispatch, selectAsync, selectFrom } from "@will-be-done/hyperdb";
import { action, selector } from "@will-be-done/slices";
import {
  applyQuickEntry,
  createTaskInSection,
  dailyEntryDateOfTask,
  getDMY,
  inboxProjectSectionId,
  projectSectionTasksByState,
  tasksByIds,
  toggleTaskState,
} from "@will-be-done/slices/space";
import { v } from "@will-be-done/hyperdb";
import { uuidv7 } from "uuidv7";
import { spaceDBConfig } from "../src/db/configs";
import { closeDatabases, getHyperDB, getMainHyperDB } from "../src/db/db";
import { getEnvConfig } from "../src/env";
import { dbsTable } from "../src/slices/dbSlice";
import {
  parseNote,
  planNoteSync,
  type NotePlan,
  type NoteState,
} from "./note-plan";
import { resolveSpaceId } from "./wbd-agent-cli-utils";

const usage =
  "Usage: wbd note sync FILE [--dry-run] [--tick-done] [--space ID] [--json]";

/** Editors save while you type, and sync tools write in steps. */
const settleMs = 10_000;
const staleLockMs = 5 * 60_000;
export const conflictCopy = /sync-conflict|conflict(?:ed)? copy|\(conflict/i;
const conflictMarker = /^(?:<{7}|>{7}) /m;

const allSpaces = selector({
  name: "noteCliAllSpaces",
  args: {},
  handler: function* noteCliAllSpaces() {
    const dbs = yield* selectFrom(dbsTable, "byIdTypes");
    return dbs.filter((db) => db.type === "space");
  },
});

const entryArg = v.object({
  title: v.string(),
  date: v.optional(v.string()),
  time: v.optional(v.string()),
  durationMinutes: v.optional(v.number()),
});
const tasksWithEntryArg = v.array(
  v.object({ taskId: v.string(), entry: entryArg }),
);

function* plannedDay(taskId: string) {
  const date = yield* dailyEntryDateOfTask({ taskId });
  return date && getDMY(date);
}

/** One transaction, so a stopped run changes everything or nothing. */
const applyNotePlan = action({
  name: "applyNotePlan",
  args: {
    today: v.string(),
    create: tasksWithEntryArg,
    change: tasksWithEntryArg,
    toggle: v.array(v.string()),
  },
  handler: function* applyNotePlan({ today, create, change, toggle }) {
    const projectSectionId = yield* inboxProjectSectionId({});
    for (const { taskId, entry } of create) {
      yield* createTaskInSection({
        projectSectionId,
        position: "append",
        taskAttrs: { id: taskId, title: entry.title },
      });
    }
    for (const { taskId, entry } of [...create, ...change]) {
      const date =
        entry.date ??
        (entry.time === undefined
          ? undefined
          : ((yield* plannedDay(taskId)) ?? today));
      yield* applyQuickEntry({
        taskId,
        ...entry,
        ...(date === undefined ? {} : { date }),
      });
    }
    for (const taskId of toggle) yield* toggleTaskState({ taskId });
  },
});

function readNote(file: string): { bytes: Buffer; writtenAt: Date } {
  const bytes = fs.readFileSync(file);
  return { bytes, writtenAt: fs.statSync(file).mtime };
}

/** Says why the note must not be read now, or undefined when it is fine. */
export function reasonToWait(
  content: string,
  writtenAt: Date,
  previous: string,
): string | undefined {
  const age = Date.now() - writtenAt.getTime();
  if (age >= 0 && age < settleMs) return "The note changed seconds ago";
  if (content.trim() === "") return "The note is empty";
  if (content.includes("\0")) return "The note is not complete";
  if (conflictMarker.test(content)) return "The note has conflict markers";
  // Deleted lines at the end look the same, and they need no work.
  if (content !== previous && previous.startsWith(content)) {
    return "The end of the note is missing, or was deleted";
  }
  return undefined;
}

function readState(stateFile: string): NoteState {
  if (!fs.existsSync(stateFile)) return { content: "", links: [] };
  // A damaged file must stop the run. Without it, tasks could appear twice.
  const state = JSON.parse(fs.readFileSync(stateFile, "utf8")) as NoteState;
  if (typeof state.content !== "string" || !Array.isArray(state.links)) {
    throw new Error(`Damaged state file: ${stateFile}`);
  }
  return state;
}

function writeState(stateFile: string, state: NoteState) {
  const next = `${stateFile}.next`;
  fs.writeFileSync(next, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(next, stateFile);
}

async function withLock<T>(lockFile: string, run: () => Promise<T>) {
  const lockedAt = fs.statSync(lockFile, { throwIfNoEntry: false })?.mtimeMs;
  if (lockedAt !== undefined && Date.now() - lockedAt > staleLockMs) {
    fs.rmSync(lockFile, { force: true });
  }
  try {
    fs.closeSync(fs.openSync(lockFile, "wx"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    throw new Error("Another note sync is running", { cause: error });
  }
  try {
    return await run();
  } finally {
    fs.rmSync(lockFile, { force: true });
  }
}

/**
 * Ticks single boxes in place. Each write replaces one byte, and only if the
 * note is still the one that was read.
 */
export function tickBoxes(file: string, expected: Buffer, offsets: number[]) {
  const current = Buffer.from(expected);
  const handle = fs.openSync(file, "r+");
  try {
    for (const offset of offsets) {
      if (!fs.readFileSync(file).equals(current)) {
        throw new Error(
          "The note changed in the meantime, so no further box was ticked.",
        );
      }
      fs.writeSync(handle, "x", offset);
      current.write("x", offset);
    }
  } finally {
    fs.closeSync(handle);
  }
  return current;
}

const describePlan = (plan: NotePlan) => ({
  created: plan.create.map(({ entry }) => entry),
  changed: plan.change.map(({ entry }) => entry),
  finished: plan.finish.map(({ title }) => title),
  reopened: plan.reopen.map(({ title }) => title),
});

async function syncNote(
  file: string,
  options: { dryRun: boolean; tickDone: boolean; space?: string },
) {
  if (conflictCopy.test(path.basename(file))) {
    throw new Error(`This file is a conflict copy: ${file}`);
  }
  const { bytes, writtenAt } = readNote(file);
  // Half of a character at the end of a cut file throws here.
  const content = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(bytes);

  const spaceId = resolveSpaceId(
    options.space,
    await selectAsync(await getMainHyperDB(), {
      selector: allSpaces,
      args: {},
    }),
  );
  const { db } = await getHyperDB(spaceDBConfig(spaceId));

  const stateDir = path.join(getEnvConfig().WBD_DB_PATH, "note-sync");
  const key = createHash("sha256")
    .update(`${spaceId}\n${fs.realpathSync(file)}`)
    .digest("hex")
    .slice(0, 32);
  const stateFile = path.join(stateDir, `${key}.json`);

  const run = async () => {
    const state = readState(stateFile);
    const skipped = reasonToWait(content, writtenAt, state.content);
    if (skipped) return { spaceId, skipped };

    const now = new Date();
    const { items, indented } = parseNote(content);
    const known = (
      rows: { id: string; title: string; state: "todo" | "done" }[],
    ) => rows.map(({ id, title, state }) => ({ id, title, state }));
    const loadLinked = async (ids: string[]) =>
      new Map(
        known(
          ids.length === 0
            ? []
            : await selectAsync(db, { selector: tasksByIds, args: { ids } }),
        ).map((task) => [task.id, task]),
      );
    const inboxId = await selectAsync(db, {
      selector: inboxProjectSectionId,
      args: {},
    });
    const plan = planNoteSync({
      items,
      links: state.links,
      tasks: await loadLinked(state.links.map((link) => link.taskId)),
      inboxTasks: known(
        await selectAsync(db, {
          selector: projectSectionTasksByState,
          args: { projectSectionId: inboxId, state: "todo" },
        }),
      ),
      writtenAt: writtenAt < now ? writtenAt : now,
      now,
      newId: uuidv7,
    });

    const toggle = [...plan.finish, ...plan.reopen].map(({ taskId }) => taskId);
    if (
      !options.dryRun &&
      plan.create.length + plan.change.length + toggle.length > 0
    ) {
      await asyncDispatch(
        db,
        applyNotePlan({
          today: getDMY(writtenAt < now ? writtenAt : now),
          create: plan.create,
          change: plan.change,
          toggle,
        }),
      );
    }

    // Read again after the changes: a box opened in this run stays open.
    const toggled = new Set(toggle);
    const after = await loadLinked(plan.links.map((link) => link.taskId));
    const itemsByText = new Map(items.map((item) => [item.text, item]));
    const toTick = options.tickDone
      ? plan.links.filter(
          (link) =>
            link.goneAt === undefined &&
            link.open &&
            !toggled.has(link.taskId) &&
            after.get(link.taskId)?.state === "done",
        )
      : [];

    if (!options.dryRun) {
      // The app is done first. If this write fails, the next run finds the new
      // tasks by their title.
      writeState(stateFile, { content, links: plan.links });
      if (toTick.length > 0) {
        const ticked = tickBoxes(
          file,
          bytes,
          toTick.flatMap((link) => itemsByText.get(link.text)?.openMarks ?? []),
        );
        for (const link of toTick) link.open = false;
        writeState(stateFile, {
          content: ticked.toString("utf8"),
          links: plan.links,
        });
      }
    }
    return {
      spaceId,
      ...(options.dryRun ? { dryRun: true } : {}),
      ...describePlan(plan),
      ...(options.tickDone ? { ticked: toTick.map((link) => link.title) } : {}),
      ...(indented > 0 ? { indentedLinesSkipped: indented } : {}),
    };
  };

  // A dry run writes nothing, not even a lock.
  if (options.dryRun) return run();
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  return withLock(`${stateFile}.lock`, run);
}

/** Runs `wbd note ...` and returns the result to print. */
export async function runNoteCommand(args: string[]): Promise<unknown> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "dry-run": { type: "boolean", default: false },
      "tick-done": { type: "boolean", default: false },
      space: { type: "string" },
    },
  });
  const [command, file, ...rest] = positionals;
  if (command !== "sync" || !file || rest.length > 0) throw new Error(usage);
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Note not found: ${file}`);
  }
  try {
    return await syncNote(file, {
      dryRun: values["dry-run"],
      tickDone: values["tick-done"],
      space: values.space,
    });
  } finally {
    await closeDatabases();
  }
}
