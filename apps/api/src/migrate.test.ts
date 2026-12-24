import { afterEach, describe, expect, it } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDirs: string[] = [];

afterEach(() => {
  for (const dir of dbDirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

const runBun = async (dbDir: string, args: string[]) => {
  const proc = Bun.spawn(["bun", ...args], {
    cwd: import.meta.dir,
    env: {
      PATH: process.env.PATH ?? "",
      WBD_DB_ENGINE: "sqlite",
      WBD_DB_PATH: dbDir,
      WBD_BACKUP_S3_ENABLED: "false",
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, out, err] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code, output: out + err };
};

const spaceId = "019e9592-0000-7000-8000-000000000001";

const registerSpace = `
import { asyncDispatch } from "@will-be-done/hyperdb";
import { getMainHyperDB, closeDatabases } from "./db/db";
import { getDbByIdOrCreate } from "./slices/dbSlice";
import { register } from "./slices/authSlice";
await asyncDispatch(await getMainHyperDB(), register({ email: "migrate@example.com", hashedPassword: "not-a-real-hash" }));
await asyncDispatch(await getMainHyperDB(), getDbByIdOrCreate({ id: "${spaceId}", type: "space", userId: "user-1" }));
await closeDatabases();
`;

describe("migrate command", () => {
  it("opens every user and space database, then exits", async () => {
    const dbDir = mkdtempSync(join(tmpdir(), "wbd-migrate-test-"));
    dbDirs.push(dbDir);
    const seeded = await runBun(dbDir, ["-e", registerSpace]);
    expect(seeded.code).toBe(0);

    const run = await runBun(dbDir, [join(import.meta.dir, "migrate.ts")]);

    expect(run.output).not.toContain("error");
    expect(run.code).toBe(0);
    expect(run.output).toContain(`Migrated space ${spaceId}`);
    expect(run.output).toContain("Migrated user ");
    expect(run.output).toContain("Migrated 2 databases");
    const space = new Database(join(dbDir, `space-${spaceId}.sqlite`), {
      readonly: true,
    });
    const applied = space
      .query<{ c: number }, []>("select count(*) c from space_migrations")
      .get();
    space.close();
    expect(applied?.c).toBeGreaterThan(0);
  });
});
