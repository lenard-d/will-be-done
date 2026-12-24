// Runs all database migrations, then exits. Run it only while the server is
// stopped, because two processes must not open the same database.
//   bun /app/apps/api/src/migrate.ts
import { closeDatabases } from "./db/db";
import { migrateAllDatabases } from "./db/migrateAll";

try {
  await migrateAllDatabases();
} finally {
  await closeDatabases();
}
