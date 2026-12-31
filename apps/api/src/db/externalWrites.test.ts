import { Database } from "bun:sqlite";
import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { watchExternalWrites } from "./db";

const spaceId = "019e9592-0000-7000-8000-000000000001";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

const createDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "wbd-external-writes-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

const open = (path: string) => {
  const db = new Database(path);
  cleanups.push(() => db.close());
  db.run("PRAGMA journal_mode=WAL;");
  return db;
};

// Longer than one poll interval.
const nextPoll = () => Bun.sleep(400);

describe("writes from another process", () => {
  test("reports commits of other connections, not its own", async () => {
    const path = join(createDir(), "test.sqlite");
    const own = open(path);
    own.run("create table t (value integer)");
    const other = open(path);
    let writes = 0;
    cleanups.push(watchExternalWrites(own, () => writes++));

    own.run("insert into t values (1)");
    await nextPoll();
    expect(writes).toBe(0);

    other.run("insert into t values (2)");
    other.run("insert into t values (3)");
    await nextPoll();
    expect(writes).toBe(1);

    await nextPoll();
    expect(writes).toBe(1);
  });

  test("notifies the subscribers of a space database", async () => {
    const dir = createDir();
    const script = `
      import { Database } from "bun:sqlite";
      import { getHyperDB, closeDatabases } from "./db";
      import { spaceDBConfig } from "./configs";
      import { subscriptionManager } from "../subscriptionManager";
      await getHyperDB(spaceDBConfig("${spaceId}"));
      let count = 0;
      await subscriptionManager.subscribe("${spaceId}", "space", () => count++);
      await Bun.sleep(400);
      count = 0;
      const other = new Database(process.env.WBD_DB_PATH + "/space-${spaceId}.sqlite");
      other.run("PRAGMA user_version = 7");
      other.close();
      await Bun.sleep(400);
      await closeDatabases();
      console.log("notifications=" + count);
    `;
    const proc = Bun.spawn(["bun", "-e", script], {
      cwd: import.meta.dir,
      env: {
        PATH: process.env.PATH ?? "",
        WBD_DB_ENGINE: "sqlite",
        WBD_DB_PATH: dir,
      },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [code, out, err] = await Promise.all([
      proc.exited,
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
    ]);
    expect(err).toBe("");
    expect(out).toContain("notifications=1");
    expect(code).toBe(0);
  });
});
