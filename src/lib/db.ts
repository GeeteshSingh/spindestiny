import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { ConfigError } from "./server/diagnose";

const globalForPrisma = globalThis as unknown as { spinDestinyPrisma?: PrismaClient };

/** Shared Prisma client (one per server process; reused across dev hot reloads). */
export function getDb(): PrismaClient {
  if (!globalForPrisma.spinDestinyPrisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString)
      throw new ConfigError("config_database_url_missing", "DATABASE_URL is not set.");
    globalForPrisma.spinDestinyPrisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
  }
  return globalForPrisma.spinDestinyPrisma;
}
