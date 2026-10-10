// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  PUBLIC_ID_PATTERN,
  deriveSessionToken,
  generatePublicId,
  hashIdempotencyKey,
  hashIp,
  hashToken,
} from "@/lib/sessions/crypto";
import { scriptedRandom, seededRandom } from "../../helpers/random";

const SECRET = "s".repeat(32);

describe("public ids", () => {
  it("are 12 lowercase base36 characters", () => {
    const rng = seededRandom(1);
    for (let i = 0; i < 1000; i++) expect(generatePublicId(rng)).toMatch(PUBLIC_ID_PATTERN);
  });

  it("map draws 0 and 35 to '0' and 'z'", () => {
    expect(generatePublicId(scriptedRandom(Array(12).fill(0)).rng)).toBe("000000000000");
    expect(generatePublicId(scriptedRandom(Array(12).fill(35)).rng)).toBe("zzzzzzzzzzzz");
  });

  it("use crypto randomness by default", () => {
    const ids = new Set(Array.from({ length: 200 }, () => generatePublicId()));
    expect(ids.size).toBe(200);
  });
});

describe("session tokens", () => {
  const key = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60";

  it("are derived deterministically from the idempotency key", () => {
    expect(deriveSessionToken(SECRET, key)).toBe(deriveSessionToken(SECRET, key));
  });

  it("differ per key and per secret", () => {
    const other = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f61";
    expect(deriveSessionToken(SECRET, key)).not.toBe(deriveSessionToken(SECRET, other));
    expect(deriveSessionToken(SECRET, key)).not.toBe(deriveSessionToken("t".repeat(32), key));
  });

  it("carry 256 bits as base64url", () => {
    expect(deriveSessionToken(SECRET, key)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("are stored only as a SHA-256 hash", () => {
    const token = deriveSessionToken(SECRET, key);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
  });

  it("idempotency keys are hashed with a different domain than tokens", () => {
    expect(hashIdempotencyKey(key)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIdempotencyKey(key)).not.toBe(hashToken(key));
  });
});

describe("IP hashing", () => {
  it("is keyed, deterministic and never contains the raw IP", () => {
    const h = hashIp(SECRET, "203.0.113.7");
    expect(h).toBe(hashIp(SECRET, "203.0.113.7"));
    expect(h).not.toContain("203.0.113.7");
    expect(h).not.toBe(hashIp("u".repeat(32), "203.0.113.7"));
    expect(h).toMatch(/^[0-9a-f]{32}$/);
  });
});
