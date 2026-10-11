import { getDb } from "@/lib/db";
import { logWarning } from "@/lib/server/log";
import { readiness } from "@/lib/server/readiness";

/**
 * Development-only: if the database is behind the code's migrations (or unreachable), say
 * so once, loudly, instead of leaving pages to fail with generic errors. Read-only.
 */
export async function checkDevelopmentDatabase() {
  if (process.env.NODE_ENV !== "development") return;
  try {
    const result = await readiness(getDb);
    if (result.ready) return;
    logWarning("dev_database_not_ready", {
      ...result.checks,
      fix: "Point DATABASE_URL at a migrated database (npm run dev:local-test), or apply migrations to the intended database with npm run db:migrate:prod.",
    });
  } catch {
    // Never block start-up.
  }
}
