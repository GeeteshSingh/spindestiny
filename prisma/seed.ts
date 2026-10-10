/**
 * Creates or updates the admin account from ADMIN_EMAIL and ADMIN_PASSWORD (Phase 6).
 *
 *   npm run db:seed
 *
 * Touches only the AdminUser table. Refuses the example placeholder and short passwords.
 * Never prints the password. Re-running resets the password and clears any lockout.
 */
import { MIN_PASSWORD_LENGTH } from "@/lib/admin/password";
import { upsertAdmin } from "@/lib/admin/service";
import { getDb } from "@/lib/db";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // File absent — fine.
  }
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || !email.includes("@")) throw new Error("Set ADMIN_EMAIL to the admin's email.");
  if (password === "change-me-before-seeding")
    throw new Error("ADMIN_PASSWORD is still the example placeholder. Choose a real password.");
  if (password.length < MIN_PASSWORD_LENGTH)
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  const admin = await upsertAdmin(getDb(), email, password);
  console.log(`Admin account ready: ${admin.email}`);
  await getDb().$disconnect();
}

main().catch(async (error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
