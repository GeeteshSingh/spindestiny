import { defineConfig } from "prisma/config";

// The Prisma CLI does not read Next.js env files. Load them here so
// `npm run db:*` works from a fresh checkout after `cp .env.example .env.local`.
// Variables already present in the environment (CI, Vercel) take precedence.
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // File absent — fine.
  }
}

export default defineConfig({
  schema: "./schema.prisma",
  datasource: {
    url: process.env.DATABASE_URL ?? "",
    // Only needed for `migrate diff --from-migrations` (drift check in the migration test).
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
