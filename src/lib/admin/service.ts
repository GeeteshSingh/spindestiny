import { createHash, randomBytes } from "node:crypto";
import type { AdminUser, Prisma, PrismaClient, ReportReason } from "@prisma/client";
import { admit } from "@/lib/rate-limit/limiter";
import type { RateLimitStore } from "@/lib/rate-limit/store";
import type { ServerConfig } from "@/lib/server/config";
import { PUBLIC_ID_PATTERN, hashIp } from "@/lib/sessions/crypto";
import { dummyPasswordHash, hashPassword, verifyPassword } from "./password";
import { logError } from "@/lib/server/log";
import { PLATFORM_LIMITS } from "@/lib/reels/service";

/**
 * Admin accounts, sessions, moderation and the audit log (Phase 6, ADR-027).
 * Every state-changing admin action writes an AuditEvent in the same transaction.
 */

export const ADMIN_COOKIE = "sd_admin";
export const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000; // 8 hours, absolute
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
const LOGIN_WINDOWS = [{ limit: 10, windowMs: 15 * 60 * 1000 }];
const REPORT_WINDOWS = [{ limit: 5, windowMs: 60 * 60 * 1000 }];

export type AdminDeps = {
  db: PrismaClient;
  config: ServerConfig;
  rateLimitStore: RateLimitStore;
  now: () => Date;
};

export type AdminIdentity = Pick<AdminUser, "id" | "email" | "role">;

type Tx = Prisma.TransactionClient;

const hashAdminToken = (token: string) =>
  createHash("sha256").update(`admin-session-hash:v1:${token}`).digest("hex");
const emailKey = (secret: string, email: string) =>
  createHash("sha256").update(`${secret}:admin-email:v1:${email}`).digest("hex").slice(0, 32);
export const normaliseEmail = (email: string) => email.trim().toLowerCase();

async function audit(
  db: Tx | PrismaClient,
  event: {
    adminId: string | null;
    action: string;
    targetType?: string;
    targetId?: string;
    details?: Prisma.InputJsonValue;
  }
) {
  await db.auditEvent.create({ data: { ...event, details: event.details ?? {} } });
}

async function throttled(deps: AdminDeps, bucket: string, windows: typeof LOGIN_WINDOWS) {
  try {
    const decision = await admit(
      deps.rateLimitStore,
      bucket,
      windows,
      randomBytes(8).toString("hex"),
      deps.now().getTime()
    );
    return decision.allowed ? null : decision.retryAfterSeconds;
  } catch (error) {
    logError("rate_limit_store_error", {}, error);
    return null; // fail open, like the game API (ADR-023)
  }
}

/** Creates or updates an admin (seed script and tests). Never logs the password. */
export async function upsertAdmin(db: PrismaClient, email: string, password: string) {
  const passwordHash = await hashPassword(password);
  const normalised = normaliseEmail(email);
  return db.adminUser.upsert({
    where: { email: normalised },
    create: { email: normalised, passwordHash },
    update: { passwordHash, failedLogins: 0, lockedUntil: null },
  });
}

export type LoginResult =
  | { outcome: "ok"; token: string; expiresAt: Date; admin: AdminIdentity }
  | { outcome: "invalid" }
  | { outcome: "locked" }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

export async function login(
  deps: AdminDeps,
  input: { email: string; password: string; ip: string }
): Promise<LoginResult> {
  const email = normaliseEmail(input.email);
  const secret = deps.config.hmacSecret;
  for (const bucket of [
    `admin-login-ip:${hashIp(secret, input.ip)}`,
    `admin-login-email:${emailKey(secret, email)}`,
  ]) {
    const retry = await throttled(deps, bucket, LOGIN_WINDOWS);
    if (retry !== null) return { outcome: "rate_limited", retryAfterSeconds: retry };
  }

  const now = deps.now();
  const admin = await deps.db.adminUser.findUnique({ where: { email } });
  if (!admin || admin.disabledAt) {
    await verifyPassword(input.password, await dummyPasswordHash()); // same cost either way
    await audit(deps.db, {
      adminId: admin?.id ?? null,
      action: "admin.login.failed",
      details: { reason: admin ? "disabled" : "unknown_account" },
    });
    return { outcome: "invalid" };
  }
  if (admin.lockedUntil && admin.lockedUntil.getTime() > now.getTime()) {
    await audit(deps.db, { adminId: admin.id, action: "admin.login.locked" });
    return { outcome: "locked" };
  }
  if (!(await verifyPassword(input.password, admin.passwordHash))) {
    const failedLogins = admin.failedLogins + 1;
    const lock = failedLogins >= MAX_FAILED_LOGINS;
    await deps.db.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: admin.id },
        data: {
          failedLogins: lock ? 0 : failedLogins,
          lockedUntil: lock ? new Date(now.getTime() + LOCKOUT_MS) : admin.lockedUntil,
        },
      });
      await audit(tx, {
        adminId: admin.id,
        action: "admin.login.failed",
        details: { reason: "wrong_password", lockedOut: lock },
      });
    });
    return lock ? { outcome: "locked" } : { outcome: "invalid" };
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + ADMIN_SESSION_MS);
  await deps.db.$transaction(async (tx) => {
    await tx.adminUser.update({
      where: { id: admin.id },
      data: { failedLogins: 0, lockedUntil: null },
    });
    await tx.adminSession.create({
      data: { tokenHash: hashAdminToken(token), adminId: admin.id, createdAt: now, expiresAt },
    });
    await audit(tx, { adminId: admin.id, action: "admin.login" });
  });
  return { outcome: "ok", token, expiresAt, admin: { id: admin.id, email, role: admin.role } };
}

/** The signed-in admin for a cookie token, or null (missing, expired, revoked, disabled). */
export async function currentAdmin(
  deps: Pick<AdminDeps, "db" | "now">,
  token: string | undefined
): Promise<AdminIdentity | null> {
  if (!token || token.length > 100) return null;
  const session = await deps.db.adminSession.findUnique({
    where: { tokenHash: hashAdminToken(token) },
    include: { admin: true },
  });
  if (!session || session.revokedAt || session.admin.disabledAt) return null;
  if (session.expiresAt.getTime() <= deps.now().getTime()) return null;
  return { id: session.admin.id, email: session.admin.email, role: session.admin.role };
}

export async function logout(deps: AdminDeps, token: string | undefined) {
  const admin = await currentAdmin(deps, token);
  if (!admin || !token) return;
  await deps.db.$transaction(async (tx) => {
    await tx.adminSession.update({
      where: { tokenHash: hashAdminToken(token) },
      data: { revokedAt: deps.now() },
    });
    await audit(tx, { adminId: admin.id, action: "admin.logout" });
  });
}

// --- Moderation -------------------------------------------------------------

export type ModerationResult = { outcome: "ok" } | { outcome: "not_found" };

/**
 * Hides or shows a completed character. Hidden characters disappear from the public page,
 * the API and every leaderboard (existing visibility rule). Hiding also closes its open
 * reports as actioned. Idempotent; every call is audited.
 */
export async function setCharacterHidden(
  deps: AdminDeps,
  admin: AdminIdentity,
  characterId: string,
  hidden: boolean,
  note?: string
): Promise<ModerationResult> {
  if (!PUBLIC_ID_PATTERN.test(characterId)) return { outcome: "not_found" };
  const now = deps.now();
  return deps.db.$transaction(async (tx) => {
    const character = await tx.character.findUnique({
      where: { id: characterId },
      select: { id: true, completedAt: true, hiddenAt: true },
    });
    if (!character || !character.completedAt) return { outcome: "not_found" as const };
    await tx.character.update({
      where: { id: characterId },
      data: { hiddenAt: hidden ? (character.hiddenAt ?? now) : null },
    });
    // Reels follow visibility (Phase 12): a hidden character's videos are never published,
    // and its pending renders stop. The retention job deletes the files.
    let rendersCancelled = 0;
    if (hidden) {
      rendersCancelled = (
        await tx.reelRender.updateMany({
          where: { characterId, status: { in: ["QUEUED", "RENDERING"] } },
          data: { status: "CANCELLED", leaseUntil: null, failureReason: "character_hidden" },
        })
      ).count;
      await tx.reelRender.updateMany({
        where: { characterId, status: "SUCCEEDED" },
        data: { eligible: false },
      });
      // Not-yet-started publications stop now; one already uploading is cancelled by the
      // publisher before it publishes (it re-checks visibility every step).
      await tx.publication.updateMany({
        where: { characterId, status: { in: ["PENDING_REVIEW", "APPROVED"] } },
        data: { status: "CANCELLED", lastError: "character_hidden" },
      });
    } else {
      await tx.reelRender.updateMany({
        where: {
          characterId,
          status: "SUCCEEDED",
          durationMs: { gte: PLATFORM_LIMITS.minDurationMs, lte: PLATFORM_LIMITS.maxDurationMs },
          sizeBytes: { gt: 0, lte: PLATFORM_LIMITS.maxBytes },
        },
        data: { eligible: true },
      });
    }
    let reportsClosed = 0;
    if (hidden) {
      reportsClosed = (
        await tx.moderationReport.updateMany({
          where: { characterId, status: "OPEN" },
          data: { status: "ACTIONED", resolvedAt: now, resolvedById: admin.id },
        })
      ).count;
    }
    await audit(tx, {
      adminId: admin.id,
      action: hidden ? "character.hide" : "character.unhide",
      targetType: "character",
      targetId: characterId,
      details: {
        reportsClosed,
        ...(rendersCancelled ? { rendersCancelled } : {}),
        ...(note ? { note: note.slice(0, 200) } : {}),
      },
    });
    return { outcome: "ok" as const };
  });
}

export async function dismissReport(
  deps: AdminDeps,
  admin: AdminIdentity,
  reportId: string
): Promise<ModerationResult> {
  return deps.db.$transaction(async (tx) => {
    const report = await tx.moderationReport.findUnique({ where: { id: reportId } });
    if (!report) return { outcome: "not_found" as const };
    if (report.status === "OPEN") {
      await tx.moderationReport.update({
        where: { id: reportId },
        data: { status: "DISMISSED", resolvedAt: deps.now(), resolvedById: admin.id },
      });
    }
    await audit(tx, {
      adminId: admin.id,
      action: "report.dismiss",
      targetType: "report",
      targetId: reportId,
      details: { characterId: report.characterId, previousStatus: report.status },
    });
    return { outcome: "ok" as const };
  });
}

// --- Public reports ---------------------------------------------------------

export type ReportResult =
  | { outcome: "ok" }
  | { outcome: "not_found" }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

/** A visitor reports a public character. No identity or free text is stored. */
export async function createReport(
  deps: AdminDeps,
  input: { characterId: string; reason: ReportReason; ip: string }
): Promise<ReportResult> {
  if (!PUBLIC_ID_PATTERN.test(input.characterId)) return { outcome: "not_found" };
  const character = await deps.db.character.findFirst({
    where: { id: input.characterId, completedAt: { not: null }, hiddenAt: null },
    select: { id: true },
  });
  if (!character) return { outcome: "not_found" };
  const retry = await throttled(
    deps,
    `report:${hashIp(deps.config.hmacSecret, input.ip)}`,
    REPORT_WINDOWS
  );
  if (retry !== null) return { outcome: "rate_limited", retryAfterSeconds: retry };
  await deps.db.moderationReport.create({
    data: { characterId: character.id, reason: input.reason, createdAt: deps.now() },
  });
  return { outcome: "ok" };
}

// --- Read models for the admin pages ---------------------------------------

export async function dashboard(db: PrismaClient) {
  const [completed, hidden, open, openReports] = await Promise.all([
    db.character.count({ where: { completedAt: { not: null } } }),
    db.character.count({ where: { hiddenAt: { not: null } } }),
    db.generationSession.count({ where: { status: "OPEN" } }),
    db.moderationReport.count({ where: { status: "OPEN" } }),
  ]);
  return { completed, hidden, openSessions: open, openReports };
}

export async function recentCharacters(db: PrismaClient, query: string | undefined, take = 30) {
  const q = query?.trim();
  return db.character.findMany({
    where: {
      completedAt: { not: null },
      ...(q
        ? PUBLIC_ID_PATTERN.test(q)
          ? { id: q }
          : {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { playerName: { contains: q, mode: "insensitive" } },
              ],
            }
        : {}),
    },
    orderBy: { completedAt: "desc" },
    take,
    select: {
      id: true,
      name: true,
      playerName: true,
      alignment: true,
      score: true,
      rarity: true,
      completedAt: true,
      hiddenAt: true,
      _count: { select: { reports: { where: { status: "OPEN" } } } },
    },
  });
}

export async function openReports(db: PrismaClient, take = 50) {
  return db.moderationReport.findMany({
    where: { status: "OPEN" },
    orderBy: { createdAt: "asc" },
    take,
    include: { character: { select: { id: true, name: true, hiddenAt: true } } },
  });
}

export async function auditLog(db: PrismaClient, take = 100) {
  return db.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take });
}
