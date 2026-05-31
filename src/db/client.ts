import "server-only";

import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import { migrate } from "drizzle-orm/libsql/migrator";

import * as schema from "./schema";

/**
 * Drizzle client over libsql (SQLite-compatible), the zero-setup default driver.
 * Migrations from ./drizzle are applied automatically on first access, so
 * `npm run dev` works with no DB infrastructure and no manual migrate step.
 *
 * To move to Postgres, see src/db/schema.pg.ts and README.md.
 */

function resolveUrl(): string {
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl && /^postgres(ql)?:\/\//i.test(dbUrl)) {
    throw new Error(
      "A Postgres DATABASE_URL is set, but this PoC defaults to the SQLite/libsql driver. " +
        "Follow src/db/schema.pg.ts + README.md to switch the driver, or unset DATABASE_URL " +
        "to use zero-setup SQLite.",
    );
  }
  if (dbUrl) return dbUrl; // a libsql url (file: or libsql:) is fine as-is
  const path = process.env.SQLITE_PATH ?? "./warranty.db";
  return path.startsWith("file:") || path.startsWith("libsql:") ? path : `file:${path}`;
}

// Cache the client + db across hot reloads in dev to avoid leaking connections.
const globalForDb = globalThis as unknown as {
  __warrantyDb?: LibSQLDatabase<typeof schema>;
  __warrantyMigrated?: Promise<void>;
};

export const db: LibSQLDatabase<typeof schema> =
  globalForDb.__warrantyDb ?? drizzle(createClient({ url: resolveUrl() }), { schema });

if (!globalForDb.__warrantyDb) globalForDb.__warrantyDb = db;

/** Apply migrations exactly once per process. Callers await this before any query. */
export function ensureMigrated(): Promise<void> {
  if (!globalForDb.__warrantyMigrated) {
    globalForDb.__warrantyMigrated = migrate(db, { migrationsFolder: "./drizzle" }).catch((err) => {
      globalForDb.__warrantyMigrated = undefined;
      throw err;
    });
  }
  return globalForDb.__warrantyMigrated;
}

export { schema };
