import type { PrismaClient } from "@prisma/client";
import { CURRENT_SEASON } from "./query";

export type AlignmentPowerStats = {
  alignment: "hero" | "villain" | "antihero";
  totalScore: number;
  averageScore: number;
  characterCount: number;
  percentage: number;
};

export type RealmPowerMeasure = {
  hero: AlignmentPowerStats;
  villain: AlignmentPowerStats;
  antihero: AlignmentPowerStats;
  totalRealmScore: number;
  totalCharacters: number;
};

export async function fetchRealmPowerMeasure(
  db: PrismaClient,
  season = CURRENT_SEASON
): Promise<RealmPowerMeasure> {
  const groups = await db.character.groupBy({
    by: ["alignment"],
    where: {
      season,
      completedAt: { not: null },
      hiddenAt: null,
    },
    _sum: { score: true },
    _avg: { score: true },
    _count: { id: true },
  });

  let heroTotal = 0;
  let heroAvg = 0;
  let heroCount = 0;

  let villainTotal = 0;
  let villainAvg = 0;
  let villainCount = 0;

  let antiheroTotal = 0;
  let antiheroAvg = 0;
  let antiheroCount = 0;

  for (const group of groups) {
    const total = group._sum.score ?? 0;
    const avg = Math.round(group._avg.score ?? 0);
    const count = group._count.id ?? 0;

    if (group.alignment === "HERO") {
      heroTotal = total;
      heroAvg = avg;
      heroCount = count;
    } else if (group.alignment === "VILLAIN") {
      villainTotal = total;
      villainAvg = avg;
      villainCount = count;
    } else if (group.alignment === "ANTIHERO") {
      antiheroTotal = total;
      antiheroAvg = avg;
      antiheroCount = count;
    }
  }

  const totalRealmScore = heroTotal + villainTotal + antiheroTotal;
  const totalCharacters = heroCount + villainCount + antiheroCount;

  const heroPct = totalRealmScore > 0 ? Math.round((heroTotal / totalRealmScore) * 1000) / 10 : 0;
  const villainPct = totalRealmScore > 0 ? Math.round((villainTotal / totalRealmScore) * 1000) / 10 : 0;
  const antiheroPct = totalRealmScore > 0 ? Math.round((antiheroTotal / totalRealmScore) * 1000) / 10 : 0;

  return {
    hero: {
      alignment: "hero",
      totalScore: heroTotal,
      averageScore: heroAvg,
      characterCount: heroCount,
      percentage: heroPct,
    },
    villain: {
      alignment: "villain",
      totalScore: villainTotal,
      averageScore: villainAvg,
      characterCount: villainCount,
      percentage: villainPct,
    },
    antihero: {
      alignment: "antihero",
      totalScore: antiheroTotal,
      averageScore: antiheroAvg,
      characterCount: antiheroCount,
      percentage: antiheroPct,
    },
    totalRealmScore,
    totalCharacters,
  };
}
