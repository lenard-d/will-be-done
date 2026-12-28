import { afterAll, beforeAll, expect, test } from "bun:test";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conflictCopy, reasonToWait, tickBoxes } from "./note-cli";

const spaceId = "019e9592-0000-7000-8000-000000000002";
const cli = join(import.meta.dir, "wbd-agent-cli.ts");
const dir = fs.mkdtempSync(join(tmpdir(), "wbd-note-cli-test-"));
const dbDir = join(dir, "db");
const note = join(dir, "Note.md");

const runBun = async (...args: string[]) => {
  const proc = Bun.spawn(["bun", ...args], {
    cwd: import.meta.dir,
    env: {
      PATH: process.env.PATH ?? "",
      TZ: "Europe/Berlin",
      WBD_DB_ENGINE: "sqlite",
      WBD_DB_PATH: dbDir,
      WBD_BACKUP_S3_ENABLED: "false",
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code, stdout, stderr };
};

const sync = async (...options: string[]) => {
  const run = await runBun(cli, "note", "sync", note, ...options);
  expect(run).toMatchObject({ code: 0, stderr: "" });
  return JSON.parse(run.stdout) as Record<string, unknown>;
};
const tasks = async () => {
  const run = await runBun(cli, "tasks", "list", "--state", "all");
  return (
    JSON.parse(run.stdout) as {
      tasks: {
        id: string;
        title: string;
        state: string;
        durationMinutes?: number;
      }[];
    }
  ).tasks;
};
/** Saves the note as if it was written a minute ago. */
const write = (content: string | Buffer, writtenAt = Date.now() - 60_000) => {
  fs.writeFileSync(note, content);
  fs.utimesSync(note, writtenAt / 1000, writtenAt / 1000);
};

beforeAll(async () => {
  fs.mkdirSync(dbDir);
  const seed = await runBun(
    "-e",
    `import { asyncDispatch } from "@will-be-done/hyperdb";
import { getHyperDB, getMainHyperDB, closeDatabases } from "../src/db/db";
import { spaceDBConfig } from "../src/db/configs";
import { getDbByIdOrCreate } from "../src/slices/dbSlice";
await asyncDispatch(await getMainHyperDB(), getDbByIdOrCreate({ id: "${spaceId}", type: "space", userId: "user-1" }));
await getHyperDB(spaceDBConfig("${spaceId}"));
await closeDatabases();`,
  );
  expect(seed).toMatchObject({ code: 0 });
}, 30_000);

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

test("syncs a note, and ticks it only when asked", async () => {
  const text = "# Übersicht\r\n- [ ] Sheet 9 um 14 Uhr 90m\r\n- [ ] Büro";
  write(text);

  expect(await sync("--dry-run")).toMatchObject({
    dryRun: true,
    created: [{ title: "Sheet 9", time: "14:00" }, { title: "Büro" }],
  });
  expect(await tasks()).toEqual([]);
  expect(fs.existsSync(join(dbDir, "note-sync"))).toBe(false);

  expect(await sync()).toMatchObject({ created: [{}, {}] });
  const created = await tasks();
  expect(created).toMatchObject([
    { title: "Sheet 9", state: "todo", durationMinutes: 90 },
    { title: "Büro", state: "todo" },
  ]);
  const quiet = { created: [], changed: [], finished: [], reopened: [] };
  expect(await sync()).toMatchObject(quiet);

  await runBun(cli, "tasks", "toggle", created[1].id);
  await sync();
  expect(fs.readFileSync(note, "utf8")).toBe(text);
  expect(await sync("--tick-done", "--dry-run")).toMatchObject({
    ticked: ["Büro"],
  });
  expect(fs.readFileSync(note, "utf8")).toBe(text);
  await sync("--tick-done");
  const ticked = text.replace("[ ] Büro", "[x] Büro");
  expect(fs.readFileSync(note, "utf8")).toBe(ticked);

  write(ticked.replace("[ ] Sheet 9", "[x] Sheet 9"));
  expect(await sync("--tick-done")).toMatchObject({
    ...quiet,
    finished: ["Sheet 9"],
    ticked: [],
  });
  expect((await tasks()).map((task) => task.state)).toEqual(["done", "done"]);
}, 60_000);

test("a note that is not complete is not read", () => {
  const minuteAgo = new Date(Date.now() - 60_000);
  const before = "- [ ] Rent\n- [ ] Dentist\n";
  for (const content of [
    "",
    "- [ ] Rent\n- [ ] Den",
    "- [ ] New\0\0\0",
    "<<<<<<< mine\n- [ ] New\n",
  ]) {
    expect(reasonToWait(content, minuteAgo, before)).toBeString();
  }
  expect(reasonToWait("- [ ] Typed now", new Date(), before)).toBeString();
  expect(reasonToWait(before, minuteAgo, before)).toBeUndefined();
  expect(reasonToWait(`${before}- [ ] New`, minuteAgo, before)).toBeUndefined();
});

test("a missing note and half of a character fail", async () => {
  // Half of an "ü" at the end.
  write(Buffer.from("- [ ] Mü").subarray(0, -1));
  const [half, missing] = await Promise.all([
    runBun(cli, "note", "sync", note),
    runBun(cli, "note", "sync", join(dir, "Missing.md")),
  ]);
  expect(half).toMatchObject({ code: 1, stdout: "" });
  expect(missing).toMatchObject({ code: 1, stdout: "" });
  expect(missing.stderr).toContain("Note not found");
}, 60_000);

test("a conflict copy is refused", () => {
  for (const name of [
    "Note.sync-conflict-20261230-101010-ABCDEFG.md",
    "Note (conflicted copy 2026-12-30).md",
    "Note (Conflict 1).md",
  ]) {
    expect(name).toMatch(conflictCopy);
  }
  expect("Solve the conflict.md").not.toMatch(conflictCopy);
});

test("a note that changed since it was read is not ticked", () => {
  write("- [ ] Milk\n");
  const read = fs.readFileSync(note);
  write("- [ ] Oat milk\n");
  expect(() => tickBoxes(note, read, [3])).toThrow("changed in the meantime");
  expect(fs.readFileSync(note, "utf8")).toBe("- [ ] Oat milk\n");
});
