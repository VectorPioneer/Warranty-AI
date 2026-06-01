import "server-only";

import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import { migrate } from "drizzle-orm/libsql/migrator";

import * as schema from "./schema";

/**
 * Drizzle client over libsql (SQLite-compatible). The SAME driver and schema work
 * for two deployment shapes — no dialect change:
 *   • Local dev (default): a zero-setup SQLite file (`file:` / SQLITE_PATH). No auth.
 *   • Production: a hosted libsql database such as Turso (`libsql://` / `https://`),
 *     authenticated with LIBSQL_AUTH_TOKEN (or TURSO_AUTH_TOKEN). This is what makes
 *     the app deployable to an ephemeral-filesystem host like Vercel — see README.md.
 *
 * Migrations from ./drizzle are applied automatically on first access (ensureMigrated),
 * against whichever database resolveConfig() selects — local file or remote Turso alike.
 *
 * Postgres is a separate, documented alternative (src/db/schema.pg.ts) and stays rejected
 * here so it can't be used by accident with the libsql driver.
 */

/** Match a REMOTE libsql endpoint (Turso): libsql:// (or its ws/http transports). */
const REMOTE_LIBSQL = /^(libsql|wss?|https?):\/\//i;

function resolveConfig(): { url: string; authToken?: string } {
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl && /^postgres(ql)?:\/\//i.test(dbUrl)) {
    throw new Error(
      "A Postgres DATABASE_URL is set, but this app uses the libsql driver. " +
        "Use a libsql:// (Turso) or file: URL here, or follow src/db/schema.pg.ts + " +
        "README.md to switch the driver to Postgres.",
    );
  }
  const authToken = process.env.LIBSQL_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN;
  if (dbUrl) {
    // Remote libsql (Turso) needs an auth token; a local file: libsql url does not.
    return REMOTE_LIBSQL.test(dbUrl) ? { url: dbUrl, authToken } : { url: dbUrl };
  }
  const path = process.env.SQLITE_PATH ?? "./warranty.db";
  const url = path.startsWith("file:") || path.startsWith("libsql:") ? path : `file:${path}`;
  return { url };
}

// Cache the client + db across hot reloads in dev to avoid leaking connections.
const globalForDb = globalThis as unknown as {
  __warrantyDb?: LibSQLDatabase<typeof schema>;
  __warrantyMigrated?: Promise<void>;
};

export const db: LibSQLDatabase<typeof schema> =
  globalForDb.__warrantyDb ?? drizzle(createClient(resolveConfig()), { schema });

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
