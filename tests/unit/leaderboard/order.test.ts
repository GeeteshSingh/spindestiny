// @vitest-environment node
import { describe, expect, it } from "vitest";
import { compareLeaderboard, sortLeaderboard } from "@/lib/leaderboard/order";
import { seededRandom } from "../../helpers/random";

const t = (iso: string) => new Date(iso);

describe("leaderboard order: score DESC, createdAt ASC, id ASC", () => {
  it("ranks higher scores first", () => {
    const sorted = sortLeaderboard([
      { id: "aaaaaaaaaaaa", score: 300, createdAt: t("2026-01-01") },
      { id: "bbbbbbbbbbbb", score: 450, createdAt: t("2026-02-01") },
    ]);
    expect(sorted.map((e) => e.score)).toEqual([450, 300]);
  });

  it("breaks score ties by earlier createdAt", () => {
    const sorted = sortLeaderboard([
      { id: "aaaaaaaaaaaa", score: 400, createdAt: t("2026-03-01") },
      { id: "zzzzzzzzzzzz", score: 400, createdAt: t("2026-01-01") },
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["zzzzzzzzzzzz", "aaaaaaaaaaaa"]);
  });

  it("breaks score and createdAt ties by id ascending (digits before letters)", () => {
    const at = t("2026-01-01T00:00:00.000Z");
    const sorted = sortLeaderboard([
      { id: "b00000000000", score: 400, createdAt: at },
      { id: "a00000000000", score: 400, createdAt: at },
      { id: "900000000000", score: 400, createdAt: at },
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["900000000000", "a00000000000", "b00000000000"]);
  });

  it("ignores completedAt: a later-completed but earlier-generated character ranks first", () => {
    const entries = [
      {
        id: "aaaaaaaaaaaa",
        score: 400,
        createdAt: t("2026-01-02"),
        completedAt: t("2026-01-02"),
      },
      {
        id: "bbbbbbbbbbbb",
        score: 400,
        createdAt: t("2026-01-01"),
        completedAt: t("2026-01-05"),
      },
    ];
    expect(sortLeaderboard(entries).map((e) => e.id)).toEqual(["bbbbbbbbbbbb", "aaaaaaaaaaaa"]);
  });

  it("compares ids by code unit, not by locale (ADR-021)", () => {
    const at = t("2026-01-01T00:00:00.000Z");
    const ids = ["zz0000000000", "aa0000000000", "a00000000000", "z00000000000"];
    const sorted = sortLeaderboard(ids.map((id) => ({ id, score: 400, createdAt: at })));
    expect(sorted.map((e) => e.id)).toEqual([
      "a00000000000",
      "aa0000000000",
      "z00000000000",
      "zz0000000000",
    ]);
    // A locale-aware comparison would differ: Danish sorts "aa" after "z".
    expect([...ids].sort((a, b) => a.localeCompare(b, "da"))).not.toEqual(sorted.map((e) => e.id));
  });

  it("returns 0 only for the same position", () => {
    const a = { id: "aaaaaaaaaaaa", score: 1, createdAt: t("2026-01-01") };
    expect(compareLeaderboard(a, { ...a })).toBe(0);
  });

  it("is total and stable: shuffled inputs always sort identically", () => {
    const rng = seededRandom(11);
    const base = Array.from({ length: 300 }, (_, i) => ({
      id: (i * 7919).toString(36).padStart(12, "0"),
      score: 300 + rng.int(0, 5),
      createdAt: new Date(Date.UTC(2026, 0, 1 + rng.int(0, 3))),
    }));
    const expected = sortLeaderboard(base).map((e) => e.id);
    for (let round = 0; round < 20; round++) {
      const shuffled = [...base];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = rng.int(0, i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
      }
      expect(sortLeaderboard(shuffled).map((e) => e.id)).toEqual(expected);
    }
  });

  it("does not modify its input", () => {
    const input = [
      { id: "aaaaaaaaaaaa", score: 1, createdAt: t("2026-01-01") },
      { id: "bbbbbbbbbbbb", score: 2, createdAt: t("2026-01-01") },
    ];
    const copy = [...input];
    sortLeaderboard(input);
    expect(input).toEqual(copy);
  });
});
