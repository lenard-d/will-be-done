import { execMaybeAsync, type HyperDB } from "@will-be-done/hyperdb";

/** Wait until local changes reach persistent storage. */
export async function waitForLocalPersistence(db: HyperDB): Promise<void> {
  if (db.waitForPersistence) await execMaybeAsync(db.waitForPersistence());
}
