import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const spaceId = "019e9592-0000-7000-8000-000000000001";
const cli = join(import.meta.dir, "wbd-agent-cli.ts");
const dbDir = mkdtempSync(join(tmpdir(), "wbd-agent-cli-test-"));

const runBun = async (args: string[], dbPath = dbDir) => {
  const proc = Bun.spawn(["bun", ...args], {
    cwd: import.meta.dir,
    env: {
      PATH: process.env.PATH ?? "",
      WBD_DB_ENGINE: "sqlite",
      WBD_DB_PATH: dbPath,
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

const seed = `
import { asyncDispatch, selectAsync } from "@will-be-done/hyperdb";
import * as space from "@will-be-done/slices/space";
import { getHyperDB, getMainHyperDB, closeDatabases } from "../src/db/db";
import { spaceDBConfig } from "../src/db/configs";
import { getDbByIdOrCreate } from "../src/slices/dbSlice";
await asyncDispatch(await getMainHyperDB(), getDbByIdOrCreate({ id: "${spaceId}", type: "space", userId: "user-1" }));
const { db } = await getHyperDB(spaceDBConfig("${spaceId}"));
const [section] = await selectAsync(db, { selector: space.allProjectSections, args: {} });
const add = (title, content, state = "todo") => asyncDispatch(db, space.createTaskInSection({
  projectSectionId: section.id, position: "append", taskAttrs: { title, content, state },
}));
await add("Übergabe Büro planen", "Schlüssel für Jannes");
await add("Milch kaufen");
await add("Büro streichen", undefined, "done");
await closeDatabases();
`;

const listTitles = async (...args: string[]) => {
  const run = await runBun([cli, "tasks", "list", ...args]);
  expect(run).toMatchObject({ code: 0, stderr: "" });
  const { tasks } = JSON.parse(run.stdout) as { tasks: { title: string }[] };
  return tasks.map((task) => task.title);
};

beforeAll(async () => {
  expect(await runBun(["-e", seed])).toMatchObject({ code: 0 });
}, 30_000);

afterAll(() => rmSync(dbDir, { recursive: true, force: true }));

describe("wbd tasks list", () => {
  test("returns only the tasks that match --search", async () => {
    expect(await listTitles("--search", "xqzvwk")).toEqual([]);
    expect(await listTitles("--search", "BÜRO jannes")).toEqual([
      "Übergabe Büro planen",
    ]);
    expect(
      (await listTitles("--search=buero", "--state", "all")).sort(),
    ).toEqual(["Büro streichen", "Übergabe Büro planen"]);
    expect(await listTitles()).toHaveLength(2);
  }, 30_000);

  test("rejects a project that does not exist", async () => {
    const run = await runBun([cli, "tasks", "list", "--project", "typo"]);
    expect(run).toMatchObject({ code: 1, stdout: "" });
    expect(run.stderr).toContain("Project not found: typo");
  }, 30_000);

  test("rejects a mistyped option before it opens a database", async () => {
    const untouched = mkdtempSync(join(tmpdir(), "wbd-agent-cli-empty-"));
    try {
      const run = await runBun(
        [cli, "tasks", "list", "--serach", "Milch"],
        untouched,
      );
      expect(run).toMatchObject({ code: 1, stdout: "" });
      expect(run.stderr).toContain("--serach");
      expect(readdirSync(untouched)).toEqual([]);
    } finally {
      rmSync(untouched, { recursive: true, force: true });
    }
  }, 30_000);
});
