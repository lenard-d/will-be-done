import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const spaceId = "019e9592-0000-7000-8000-000000000001";
const WRITES = 150;

// Each write reads first, like the app's actions do.
const writer = `
  import { asyncDispatch, insert, selectFrom } from "@will-be-done/hyperdb";
  import { habitCompletionsTable } from "@will-be-done/slices/space";
  import { action } from "../builders";
  import { getHyperDB, closeDatabases } from "./db";
  import { spaceDBConfig } from "./configs";
  const { db } = await getHyperDB(spaceDBConfig("${spaceId}"));
  const add = action({
    name: "concurrentWriteTest",
    args: {},
    handler: function* () {
      yield* selectFrom(habitCompletionsTable, "byHabitCompletedAt")
        .where((q) => q.eq("habitId", "habit"));
      yield* insert(habitCompletionsTable, [
        { type: "habit_completion", id: crypto.randomUUID(), habitId: "habit", completedAt: 1 },
      ]);
    },
  });
  if (process.env.WRITES) {
    console.log("ready");
    for await (const _ of Bun.stdin.stream()) break;
  }
  let failed = 0;
  for (let i = 0; i < Number(process.env.WRITES ?? 0); i++) {
    try {
      await asyncDispatch(db, add({}));
    } catch (error) {
      failed++;
    }
    await Bun.sleep(0);
  }
  await closeDatabases();
  console.log("failed=" + failed);
  process.exit(0);
`;

test("two processes can write to the same database at the same time", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wbd-concurrent-writes-"));
  const start = (writes?: number) =>
    Bun.spawn(["bun", "-e", writer], {
      cwd: import.meta.dir,
      env: {
        PATH: process.env.PATH ?? "",
        WBD_DB_ENGINE: "sqlite",
        WBD_DB_PATH: dir,
        ...(writes ? { WRITES: String(writes) } : {}),
      },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "inherit",
    });
  try {
    expect(await start().exited).toBe(0); // creates the database

    const outputs = await Promise.all(
      [start(WRITES), start(WRITES)].map(async (proc) => {
        await proc.stdin.write("go\n");
        await proc.stdin.end();
        return await new Response(proc.stdout).text();
      }),
    );
    for (const output of outputs) expect(output).toContain("failed=0");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);
