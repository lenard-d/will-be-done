import { afterAll, beforeAll, expect, test } from "bun:test";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLines, reasonToWait } from "./note-cli";

const spaceId = "019e9592-0000-7000-8000-000000000002";
const cli = join(import.meta.dir, "wbd-agent-cli.ts");
const dir = fs.mkdtempSync(join(tmpdir(), "wbd-note-cli-test-"));
const dbDir = join(dir, "db");
const stateDir = join(dbDir, "note-sync");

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
const wbd = async (...args: string[]) => {
  const run = await runBun(cli, ...args);
  expect(run).toMatchObject({ code: 0, stderr: "" });
  return JSON.parse(run.stdout) as Record<string, unknown>;
};
type Task = { id: string; title: string; state: string };
const tasks = async () =>
  (await wbd("tasks", "list", "--state", "all")).tasks as Task[];
const titles = async () => (await tasks()).map(({ title }) => title);

/** Saves a note as if it was written a minute ago. */
const write = (name: string, content: string | Buffer) => {
  const file = join(dir, name);
  fs.writeFileSync(file, content);
  const minuteAgo = Date.now() / 1000 - 60;
  fs.utimesSync(file, minuteAgo, minuteAgo);
  return file;
};

type Link = { taskId: string; entry?: { title: string }; goneAt?: number };
/** Edits what the command remembers about the note with this line. */
const editLink = (text: string, edit: (link: Link) => void) => {
  for (const name of fs.readdirSync(stateDir)) {
    if (!name.endsWith(".json")) continue;
    const file = join(stateDir, name);
    const links = JSON.parse(fs.readFileSync(file, "utf8")) as [string, Link][];
    const link = links.find(([line]) => line === text)?.[1];
    if (!link) continue;
    edit(link);
    fs.writeFileSync(file, JSON.stringify(links));
    return;
  }
  throw new Error(`No link for ${text}`);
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

test("each open line becomes one task, and the note stays as it is", async () => {
  const text =
    "# Übersicht\r\n- [ ] Sheet 9 um 14 Uhr 90m\r\n- [ ] Büro\r\n- [ ] Büro\r\n- [x] Old";
  const note = write("Note.md", text);
  const before = fs.statSync(note);

  expect(await wbd("note", "sync", note, "--dry-run")).toMatchObject({
    dryRun: true,
    created: [{ title: "Sheet 9", time: "14:00" }, { title: "Büro" }],
  });
  expect(await tasks()).toEqual([]);
  expect(fs.existsSync(stateDir)).toBe(false);

  // Two runs at the same time.
  await Promise.all([wbd("note", "sync", note), wbd("note", "sync", note)]);
  const [sheet, office] = await tasks();
  expect(await tasks()).toMatchObject([
    { title: "Sheet 9", state: "todo", durationMinutes: 90 },
    { title: "Büro", state: "todo" },
  ]);

  // The note says nothing more about a task that is done, renamed or deleted.
  await wbd("tasks", "toggle", office.id);
  await wbd("tasks", "delete", sheet.id);
  expect(await wbd("note", "sync", note)).toMatchObject({ created: [] });
  expect(await tasks()).toMatchObject([{ id: office.id, state: "done" }]);

  expect(fs.readFileSync(note, "utf8")).toBe(text);
  expect(fs.statSync(note).mtimeMs).toBe(before.mtimeMs);
}, 60_000);

test("a run that stopped continues with the saved IDs", async () => {
  const note = write("Stopped.md", "- [ ] Reserved\n- [ ] Created\n");
  await wbd("note", "sync", note);
  const before = await tasks();
  const reserved = before.find(({ title }) => title === "Reserved")!;

  // One task is missing, the other is there. Neither is confirmed.
  await wbd("tasks", "delete", reserved.id);
  for (const title of ["Reserved", "Created"]) {
    editLink(title, (link) => (link.entry = { title }));
  }
  await wbd("note", "sync", note);
  const after = await tasks();
  expect(after).toHaveLength(before.length);
  expect(after.find(({ title }) => title === "Reserved")?.id).toBe(reserved.id);
}, 60_000);

test("later edits of a line do not change its task", async () => {
  const count = async (title: string) =>
    (await titles()).filter((other) => other === title).length;
  const note = write("Edited.md", "- [ ] Dentist Friday\n- [ ] Rent\n");
  await wbd("note", "sync", note);

  // A new day keeps the title, so this is no new task. A new title is one.
  write("Edited.md", "- [x] Rent\n- [ ] Dentist Monday\n- [ ] Pay rent\n");
  expect(await wbd("note", "sync", note)).toMatchObject({
    created: [{ title: "Pay rent" }],
  });
  const rent = (await tasks()).find(({ title }) => title === "Rent")!;
  expect(rent.state).toBe("todo");

  // The line comes back after its task was done: soon, and days later.
  await wbd("tasks", "toggle", rent.id);
  write("Edited.md", "- [ ] Rent\n- [ ] Dentist Monday\n");
  await wbd("note", "sync", note);
  expect(await count("Rent")).toBe(1);
  editLink("Rent", (link) => (link.goneAt = Date.now() - 48 * 60 * 60_000));
  await wbd("note", "sync", note);
  expect(await count("Rent")).toBe(2);
  expect(await count("Dentist")).toBe(1);
}, 60_000);

test("reads open top-level checkboxes outside of code", () => {
  const read = (content: string) => [...openLines(content)];
  expect(
    read(
      "\uFEFF- [ ] Büro\r\n  - [ ] Nested\r\n\t- [ ] Deep\r\n* [ ] Star\r\n1. [ ] One\r\n- [x] Done\r\n- [-] Cancelled\r\n- Plain\r\n- [ ] \r\n",
    ),
  ).toEqual(["Büro", "Star", "One"]);
  // A shorter fence, or one with text, does not close the block.
  expect(read("~~~~\r\n~~~\r\n- [ ] Example\r\n~~~~\r\n- [ ] Büro")).toEqual([
    "Büro",
  ]);
  expect(read("```\n```js\n- [ ] Example\n```\n- [ ] Milk")).toEqual(["Milk"]);
  expect(read("```code``` text\n- [ ] Milk")).toEqual(["Milk"]);
});

test("a note that is not ready is not read", async () => {
  const minuteAgo = new Date(Date.now() - 60_000);
  for (const content of ["", "- [ ] New\0\0", "<<<<<<< mine\n- [ ] New\n"]) {
    expect(reasonToWait(content, minuteAgo)).toBeString();
  }
  expect(reasonToWait("- [ ] Typed now", new Date())).toBeString();
  expect(reasonToWait("- [ ] Rent", minuteAgo)).toBeUndefined();

  // Half of an "ü" at the end, no file, and a conflict copy.
  const cut = write("Cut.md", Buffer.from("- [ ] Mü").subarray(0, -1));
  const copy = write("Note.sync-conflict-20261230-101010-A.md", "- [ ] New");
  const runs = await Promise.all(
    [cut, join(dir, "Missing.md"), copy].map((file) =>
      runBun(cli, "note", "sync", file),
    ),
  );
  expect(runs).toMatchObject([
    { code: 1, stdout: "" },
    { code: 1, stderr: expect.stringContaining("Note not found") },
    { code: 1, stderr: expect.stringContaining("conflict copy") },
  ]);
}, 60_000);
