import { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  asyncDispatch,
  selectAsync,
  selectFrom,
  v,
} from "@will-be-done/hyperdb";
import { action, selector } from "@will-be-done/slices";
import {
  normalizeRichTextMarkdown,
  richTextMarkdownToPlainText,
} from "@will-be-done/slices/common";
import {
  applyQuickEntry,
  createTaskInSection,
  getDMY,
  inboxProjectSectionId,
  parseQuickEntry,
  projectSectionTasksByState,
  tasksByIds,
  type QuickEntry,
  type Task,
} from "@will-be-done/slices/space";
import { uuidv7 } from "uuidv7";
import { spaceDBConfig } from "../src/db/configs";
import { closeDatabases, getHyperDB, getMainHyperDB } from "../src/db/db";
import { getEnvConfig } from "../src/env";
import { dbsTable } from "../src/slices/dbSlice";
import { resolveSpaceId } from "./wbd-agent-cli-utils";

const usage = "Usage: wbd note sync FILE [--dry-run] [--space ID] [--json]";

/** Editors save while you type, and sync tools write in steps. */
const settleMs = 10_000;
/** A sync tool can remove a line for a while. Later, it is a new line. */
const returnMs = 24 * 60 * 60_000;
const conflictCopy = /sync-conflict|conflict(?:ed)? copy|\(conflict/i;
const conflictMarker = /^(?:<{7}|>{7}) /m;
const openCheckbox = /^ ?(?:[-*+]|\d+[.)]) \[ \] +(.*\S)/u;
const codeFence = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/** The task of one line. `entry` stays until the task is surely created. */
type Link = { taskId: string; entry?: QuickEntry; goneAt?: number };
/** By the text of the line. */
type Links = Map<string, Link>;

/** The different open top-level checkboxes outside of code blocks. */
export function openLines(content: string): Set<string> {
  const lines = new Set<string>();
  let fence = "";
  for (const line of content.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const [, marker, rest] = codeFence.exec(line) ?? [];
    if (fence) {
      if (marker?.startsWith(fence) && !rest.trim()) fence = "";
    } else if (marker && (marker[0] === "~" || !rest.includes("`"))) {
      fence = marker;
    } else {
      const text = openCheckbox.exec(line)?.[1];
      if (text) lines.add(text);
    }
  }
  return lines;
}

/** Says why the note must not be read now, or undefined when it is fine. */
export function reasonToWait(content: string, writtenAt: Date) {
  const age = Date.now() - writtenAt.getTime();
  if (age >= 0 && age < settleMs) return "The note changed seconds ago";
  if (content.trim() === "") return "The note is empty";
  if (content.includes("\0")) return "The note is not complete";
  if (conflictMarker.test(content)) return "The note has conflict markers";
  return undefined;
}

const allSpaces = selector({
  name: "noteCliAllSpaces",
  args: {},
  handler: function* noteCliAllSpaces() {
    const dbs = yield* selectFrom(dbsTable, "byIdTypes");
    return dbs.filter((db) => db.type === "space");
  },
});

/** One transaction. A task that a stopped run already created stays as it is. */
const createReservedTasks = action({
  name: "createReservedTasks",
  args: {
    reserved: v.array(
      v.object({
        taskId: v.string(),
        entry: v.object({
          title: v.string(),
          date: v.optional(v.string()),
          time: v.optional(v.string()),
          durationMinutes: v.optional(v.number()),
        }),
      }),
    ),
  },
  handler: function* createReservedTasks({ reserved }) {
    const projectSectionId = yield* inboxProjectSectionId({});
    for (const { taskId, entry } of reserved) {
      if ((yield* tasksByIds({ ids: [taskId] })).length > 0) continue;
      yield* createTaskInSection({
        projectSectionId,
        position: "append",
        taskAttrs: { id: taskId, title: entry.title },
      });
      yield* applyQuickEntry({ taskId, ...entry });
    }
  },
});

function readLinks(file: string): Links {
  // A damaged file must stop the run. Without it, tasks could appear twice.
  return new Map(
    fs.existsSync(file)
      ? (JSON.parse(fs.readFileSync(file, "utf8")) as [string, Link][])
      : [],
  );
}

function writeLinks(file: string, links: Links) {
  const handle = fs.openSync(`${file}.next`, "w", 0o600);
  try {
    fs.writeFileSync(handle, JSON.stringify([...links]));
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  fs.renameSync(`${file}.next`, file);
}

/** The system frees this lock when a run stops, so it can never be stale. */
function lockNotes(dir: string): Database {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = new Database(path.join(dir, "lock.sqlite"));
  lock.run("PRAGMA busy_timeout=20000;");
  lock.run("BEGIN IMMEDIATE;");
  return lock;
}

const plainTitle = (title: string) =>
  richTextMarkdownToPlainText(title, "title").trim();

function readEntry(text: string, writtenAt: Date): QuickEntry {
  const entry = parseQuickEntry(text, writtenAt) ?? { title: text };
  return {
    ...entry,
    title: normalizeRichTextMarkdown(entry.title, "title"),
    // A time without a day means the day the note was written.
    ...(entry.time && !entry.date ? { date: getDMY(writtenAt) } : {}),
  };
}

/** Updates the links to the lines of the note. New lines get a task ID. */
function linkLines(
  links: Links,
  lines: Set<string>,
  writtenAt: Date,
  inbox: Task[],
) {
  for (const [text, link] of links) {
    if (Date.now() - (link.goneAt ?? Date.now()) > returnMs) links.delete(text);
    else if (lines.has(text)) delete link.goneAt;
    else link.goneAt ??= Date.now();
  }
  const taken = new Set(
    [...links.values()].flatMap(({ taskId, goneAt }) =>
      goneAt === undefined ? [taskId] : [],
    ),
  );
  for (const text of lines) {
    if (links.has(text)) continue;
    const entry = readEntry(text, writtenAt);
    // An open Inbox task with this title is the same task.
    const same = inbox.find(
      ({ id, title }) =>
        !taken.has(id) && plainTitle(title) === plainTitle(entry.title),
    );
    const link = same ? { taskId: same.id } : { taskId: uuidv7(), entry };
    links.set(text, link);
    taken.add(link.taskId);
  }
}

async function syncNote(
  file: string,
  stateDir: string,
  { dryRun, space }: { dryRun: boolean; space?: string },
) {
  const bytes = fs.readFileSync(file);
  const writtenAt = new Date(Math.min(fs.statSync(file).mtimeMs, Date.now()));
  // Half of a character at the end of a cut file throws here.
  const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const skipped = reasonToWait(content, writtenAt);
  if (skipped) return { skipped };

  const spaces = await selectAsync(await getMainHyperDB(), {
    selector: allSpaces,
    args: {},
  });
  const spaceId = resolveSpaceId(space, spaces);
  const { db } = await getHyperDB(spaceDBConfig(spaceId));
  const key = createHash("sha256")
    .update(`${spaceId}\n${fs.realpathSync(file)}`)
    .digest("hex")
    .slice(0, 32);
  const linksFile = path.join(stateDir, `${key}.json`);

  const links = readLinks(linksFile);
  const projectSectionId = await selectAsync(db, {
    selector: inboxProjectSectionId,
    args: {},
  });
  const inbox = await selectAsync(db, {
    selector: projectSectionTasksByState,
    args: { projectSectionId, state: "todo" },
  });
  linkLines(links, openLines(content), writtenAt, inbox);

  const reserved = [...links.values()].flatMap(({ taskId, entry }) =>
    entry ? [{ taskId, entry }] : [],
  );
  const created = reserved.map(({ entry }) => entry);
  if (dryRun) return { spaceId, dryRun, created };

  // The IDs are saved first. A run that stops later continues with them.
  writeLinks(linksFile, links);
  if (reserved.length > 0) {
    await asyncDispatch(db, createReservedTasks({ reserved }));
    for (const link of links.values()) delete link.entry;
    writeLinks(linksFile, links);
  }
  return { spaceId, created };
}

/** Runs `wbd note ...` and returns the result to print. */
export async function runNoteCommand(args: string[]): Promise<unknown> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "dry-run": { type: "boolean", default: false },
      space: { type: "string" },
    },
  });
  const [command, file, ...rest] = positionals;
  if (command !== "sync" || !file || rest.length > 0) throw new Error(usage);
  if (conflictCopy.test(path.basename(file))) {
    throw new Error(`This file is a conflict copy: ${file}`);
  }
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Note not found: ${file}`);
  }
  const stateDir = path.join(getEnvConfig().WBD_DB_PATH, "note-sync");
  const dryRun = values["dry-run"];
  // A dry run writes nothing, not even a lock.
  const lock = dryRun ? undefined : lockNotes(stateDir);
  try {
    return await syncNote(file, stateDir, { dryRun, space: values.space });
  } finally {
    await closeDatabases();
    lock?.close();
  }
}
