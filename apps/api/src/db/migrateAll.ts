import { selectAsync, selectFrom } from "@will-be-done/hyperdb";
import { selector } from "../builders";
import { usersTable } from "../slices/authSlice";
import { dbsTable } from "../slices/dbSlice";
import { dbConfigByType } from "./configs";
import { getHyperDB, getMainHyperDB } from "./db";

// Each user has a user database with their id. Spaces are registered in dbs.
const liveDbs = selector({
  name: "liveDbsForMigration",
  args: {},
  handler: function* () {
    const users = yield* selectFrom(usersTable, "byIds");
    const spaces = yield* selectFrom(dbsTable, "byIdTypes");
    return [
      ...users.map((user) => ({ type: "user" as const, id: user.id })),
      ...spaces
        .filter((db) => db.type === "space" && db.deletedAt === undefined)
        .map((db) => ({ type: db.type, id: db.id })),
    ];
  },
});

export type MigratedDb = { type: "user" | "space"; id: string; ms: number };

/**
 * Opens every user and registered space database once. Opening a database runs
 * its migrations, so a deploy can apply them while the server is stopped.
 */
export async function migrateAllDatabases(
  log: (line: string) => void = console.log,
): Promise<MigratedDb[]> {
  const dbs = await selectAsync(await getMainHyperDB(), {
    selector: liveDbs,
    args: {},
  });
  const migrated: MigratedDb[] = [];
  for (const { type, id } of dbs) {
    const startedAt = performance.now();
    await getHyperDB(dbConfigByType(type, id));
    const ms = Math.round(performance.now() - startedAt);
    migrated.push({ type, id, ms });
    log(`Migrated ${type} ${id} in ${ms} ms`);
  }
  log(`Migrated ${migrated.length} databases`);
  return migrated;
}
