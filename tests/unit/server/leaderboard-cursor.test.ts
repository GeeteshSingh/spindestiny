// @vitest-environment node
import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "@/lib/leaderboard/cursor";

describe("leaderboard cursor", () => {
  const position = {
    score: 412,
    createdAtMs: Date.UTC(2026, 9, 10, 1, 2, 3, 456),
    id: "0a1b2c3d4e5f",
  };

  it("round-trips score, millisecond createdAt and id", () => {
    expect(decodeCursor(encodeCursor(position))).toEqual(position);
  });

  it("is opaque base64url", () => {
    expect(encodeCursor(position)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it.each([
    ["not base64", "%%%"],
    ["not JSON", Buffer.from("hello").toString("base64url")],
    ["missing fields", Buffer.from(JSON.stringify({ s: 1 })).toString("base64url")],
    [
      "bad id",
      Buffer.from(JSON.stringify({ s: 1, t: 1, i: "UPPERCASE123" })).toString("base64url"),
    ],
    [
      "score out of range",
      Buffer.from(JSON.stringify({ s: 999, t: 1, i: "000000000000" })).toString("base64url"),
    ],
    [
      "fractional time",
      Buffer.from(JSON.stringify({ s: 10, t: 1.5, i: "000000000000" })).toString("base64url"),
    ],
    [
      "extra keys",
      Buffer.from(JSON.stringify({ s: 10, t: 1, i: "000000000000", x: 1 })).toString("base64url"),
    ],
  ])("rejects %s", (_name, cursor) => {
    expect(decodeCursor(cursor)).toBeNull();
  });
});
