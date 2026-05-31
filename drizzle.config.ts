import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit config — drives `npm run db:generate` and `npm run db:migrate`.
 *
 * Default dialect is SQLite for zero-setup local dev. To target Postgres in
 * production, switch `dialect` to "postgresql", point `schema` at
 * `./src/db/schema.pg.ts`, and set `dbCredentials.url` to your DATABASE_URL.
 * See src/db/schema.pg.ts and README.md for the full swap.
 */
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.SQLITE_PATH ?? "./warranty.db",
  },
});
