/**
 * Retention cleanup (approved policy): marks open sessions past their 7-day window as
 * EXPIRED and deletes expired, unfinished sessions (and their characters) 30 days after
 * expiry. Completed characters are never touched.
 *
 *   npm run db:cleanup
 *
 * Scheduling (e.g. a daily cron) is configured at deployment (Phase 11).
 */
import { getDb } from "@/lib/db";
import { cleanupSessions } from "@/lib/sessions/service";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // File absent — fine.
  }
}

const db = getDb();
try {
  const result = await cleanupSessions(db, new Date());
  console.log(JSON.stringify({ event: "session_cleanup", ...result }));
} finally {
  await db.$disconnect();
}
