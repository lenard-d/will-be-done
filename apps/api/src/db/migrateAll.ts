import { selectAsync, selectFrom } from "@will-be-done/hyperdb";
import { selector } from "../builders";
import { dbsTable } from "../slices/dbSlice";
import { dbConfigByType } from "./configs";
import { getHyperDB, getMainHyperDB } from "./db";

const liveDbs = selector({
  name: "liveDbsForMigration",
  args: {},
  handler: function* () {
    const dbs = yield* selectFrom(dbsTable, "byIdTypes");
    return dbs.filter((db) => db.deletedAt === undefined);
  },
});

export type MigratedDb = { type: "user" | "space"; id: string; ms: number };

/**
 * Opens every registered user and space database once. Opening a database runs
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
