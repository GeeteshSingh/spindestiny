// @vitest-environment node
import { describe, expect, it } from "vitest";
import { generateName, nameListsV1 } from "@/lib/generation/names";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { pickTraitOption, pickWeighted, rollStat } from "@/lib/generation/select";
import { CHI_SQUARE_CRITICAL_0_001, chiSquare, seededRandom } from "../../helpers/random";

/**
 * Goodness-of-fit checks: 200,000 draws per wheel against the configured weights,
 * chi-square at alpha = 0.001. Fixed seeds make every run identical, so these are
 * deterministic rather than flaky.
 */
const N = 200_000;

function assertFits(observed: number[], probabilities: number[], seedLabel: string) {
  const df = observed.length - 1;
  const critical = CHI_SQUARE_CRITICAL_0_001[df];
  expect(critical, `no critical value for df=${df}`).toBeDefined();
  const stat = chiSquare(observed, probabilities);
  expect(stat, `${seedLabel}: chi-square ${stat.toFixed(2)} (df ${df})`).toBeLessThan(critical!);
}

describe("weighted draws match the configured odds", () => {
  it("alignment is 50/50", () => {
    const rng = seededRandom(101);
    const counts = [0, 0];
    for (let i = 0; i < N; i++)
      counts[pickWeighted(rulesV1.alignments, rng).id === "hero" ? 0 : 1]!++;
    assertFits(counts, [0.5, 0.5], "alignment");
  });

  it("stat bands follow their weights", () => {
    const rng = seededRandom(202);
    const ids = rulesV1.statBands.map((b) => b.id);
    const counts = ids.map(() => 0);
    for (let i = 0; i < N; i++) counts[ids.indexOf(rollStat(rulesV1, rng).bandId)]!++;
    assertFits(
      counts,
      rulesV1.statBands.map((b) => b.weight / 10_000),
      "stat bands"
    );
  });

  it("each stat value 1–100 has its published probability", () => {
    const rng = seededRandom(303);
    const counts = new Array<number>(100).fill(0);
    for (let i = 0; i < N; i++) counts[rollStat(rulesV1, rng).value - 1]!++;
    const probabilities = counts.map((_, i) => {
      const band = rulesV1.statBands.find((b) => i + 1 >= b.min && i + 1 <= b.max)!;
      return band.weight / 10_000 / (band.max - band.min + 1);
    });
    assertFits(counts, probabilities, "stat values");
  });

  it.each(rulesV1.traitWheels.map((w, i) => [w.id, i] as const))(
    "%s wheel options follow their weights",
    (wheelId, index) => {
      const rng = seededRandom(400 + index);
      const wheel = rulesV1.traitWheels[index]!;
      const counts = wheel.options.map(() => 0);
      for (let i = 0; i < N; i++) {
        counts[wheel.options.indexOf(pickTraitOption(rulesV1, wheelId, rng))]!++;
      }
      assertFits(
        counts,
        wheel.options.map((o) => o.weight / 10_000),
        wheelId
      );
    }
  );

  it("name parts are uniform", () => {
    const rng = seededRandom(505);
    const lists = [nameListsV1.titles, nameListsV1.givenNames, nameListsV1.epithets];
    const counts = lists.map((l) => new Map(l.map((w) => [w, 0])));
    for (let i = 0; i < N; i++) {
      const match = /^(\S+) (\S+) the (\S+)$/.exec(generateName(rng))!;
      [1, 2, 3].forEach((g, k) => counts[k]!.set(match[g]!, counts[k]!.get(match[g]!)! + 1));
    }
    counts.forEach((map, k) => {
      const observed = [...map.values()];
      assertFits(
        observed,
        observed.map(() => 1 / lists[k]!.length),
        `name list ${k}`
      );
    });
  });
});
