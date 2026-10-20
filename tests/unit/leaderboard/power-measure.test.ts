import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { fetchRealmPowerMeasure } from "@/lib/leaderboard/power-measure";

describe("fetchRealmPowerMeasure", () => {
  it("aggregates scores and calculates percentages across hero, villain, and antihero", async () => {
    const mockDb = {
      character: {
        groupBy: vi.fn().mockResolvedValue([
          {
            alignment: "HERO",
            _sum: { score: 1000 },
            _avg: { score: 500 },
            _count: { id: 2 },
          },
          {
            alignment: "VILLAIN",
            _sum: { score: 800 },
            _avg: { score: 400 },
            _count: { id: 2 },
          },
          {
            alignment: "ANTIHERO",
            _sum: { score: 200 },
            _avg: { score: 200 },
            _count: { id: 1 },
          },
        ]),
      },
    };

    const result = await fetchRealmPowerMeasure(mockDb as unknown as PrismaClient);

    expect(result.totalRealmScore).toBe(2000);
    expect(result.totalCharacters).toBe(5);

    // Hero: 1000 / 2000 = 50%
    expect(result.hero.totalScore).toBe(1000);
    expect(result.hero.averageScore).toBe(500);
    expect(result.hero.characterCount).toBe(2);
    expect(result.hero.percentage).toBe(50);

    // Villain: 800 / 2000 = 40%
    expect(result.villain.totalScore).toBe(800);
    expect(result.villain.averageScore).toBe(400);
    expect(result.villain.characterCount).toBe(2);
    expect(result.villain.percentage).toBe(40);

    // Antihero: 200 / 2000 = 10%
    expect(result.antihero.totalScore).toBe(200);
    expect(result.antihero.averageScore).toBe(200);
    expect(result.antihero.characterCount).toBe(1);
    expect(result.antihero.percentage).toBe(10);
  });

  it("handles empty database safely without division by zero or NaN", async () => {
    const mockDb = {
      character: {
        groupBy: vi.fn().mockResolvedValue([]),
      },
    };

    const result = await fetchRealmPowerMeasure(mockDb as unknown as PrismaClient);

    expect(result.totalRealmScore).toBe(0);
    expect(result.totalCharacters).toBe(0);
    expect(result.hero.percentage).toBe(0);
    expect(result.villain.percentage).toBe(0);
    expect(result.antihero.percentage).toBe(0);
  });
});
