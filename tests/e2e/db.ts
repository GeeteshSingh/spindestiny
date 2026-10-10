import type { BrowserContext } from "@playwright/test";
import { Client } from "pg";
import { hashToken } from "@/lib/sessions/crypto";

/**
 * Reads the disposable e2e database (E2E_DATABASE_URL) to check what the server
 * committed. Read-only.
 */
export async function committedCharacter(context: BrowserContext) {
  const cookie = (await context.cookies()).find((c) => c.name === "sd_session");
  if (!cookie) throw new Error("no sd_session cookie");
  const client = new Client({ connectionString: process.env.E2E_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT c.*, s.status AS "sessionStatus", s.revealed
       FROM "GenerationSession" s JOIN "Character" c ON c."sessionId" = s.id
       WHERE s."tokenHash" = $1`,
      [hashToken(cookie.value)]
    );
    if (rows.length !== 1) throw new Error(`expected one session, found ${rows.length}`);
    return rows[0] as Record<string, unknown> & {
      id: string;
      name: string;
      score: number;
      rarity: string;
      alignment: string;
      sessionStatus: string;
      revealed: string[];
      powerId: string;
      abilityId: string;
      weaponId: string;
      companionId: string;
    };
  } finally {
    await client.end();
  }
}

export async function countSessionsByKeyHash(keyHash: string): Promise<number> {
  const client = new Client({ connectionString: process.env.E2E_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT count(*)::int AS n FROM "GenerationSession" WHERE "idempotencyKey" = $1`,
      [keyHash]
    );
    return rows[0].n;
  } finally {
    await client.end();
  }
}
