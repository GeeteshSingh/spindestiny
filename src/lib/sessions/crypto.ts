import { createHash, createHmac } from "node:crypto";
import { cryptoRandom, drawInt, type RandomSource } from "@/lib/generation/random";

const BASE36 = "0123456789abcdefghijklmnopqrstuvwxyz";
export const PUBLIC_ID_LENGTH = 12;
/** Must match the "Character_id_format_check" constraint and ADR-021. */
export const PUBLIC_ID_PATTERN = /^[0-9a-z]{12}$/;

/** 12 lowercase base36 characters (~62 bits) from a secure random source. */
export function generatePublicId(rng: RandomSource = cryptoRandom): string {
  let id = "";
  for (let i = 0; i < PUBLIC_ID_LENGTH; i++) id += BASE36[drawInt(rng, 0, BASE36.length)];
  return id;
}

/**
 * The session cookie token: HMAC-SHA256 of the client's idempotency key. Deterministic,
 * so a retried or concurrent "start" with the same key gets the same cookie, while the
 * database only ever stores hashes. The idempotency key is a client-held secret
 * (UUID v4, 122 random bits); knowing it is equivalent to holding the session cookie.
 */
export function deriveSessionToken(secret: string, idempotencyKey: string): string {
  return createHmac("sha256", secret)
    .update(`session-token:v1:${idempotencyKey}`)
    .digest("base64url");
}

/** What the database stores instead of the cookie token. */
export function hashToken(token: string): string {
  return createHash("sha256").update(`session-token-hash:v1:${token}`).digest("hex");
}

export function hashIdempotencyKey(key: string): string {
  return createHash("sha256").update(`idempotency-key:v1:${key}`).digest("hex");
}

/** Keyed hash of a client IP for rate limiting. The raw IP is never stored. */
export function hashIp(secret: string, ip: string): string {
  return createHmac("sha256", secret).update(`ip:v1:${ip}`).digest("hex").slice(0, 32);
}
