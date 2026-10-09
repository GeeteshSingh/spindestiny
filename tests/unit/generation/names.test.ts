// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  MAX_NAME_LENGTH,
  NAME_PATTERN,
  formatName,
  generateName,
  nameListsV1,
  validateNameLists,
  type NameLists,
} from "@/lib/generation/names";
import { scriptedRandom } from "../../helpers/random";

const valid: NameLists = {
  titles: ["Captain", "Warden"],
  givenNames: ["Ashveil", "Vessa"],
  epithets: ["Bold", "Lantern-Bearer"],
};

function problemsWith(change: Partial<NameLists>) {
  return validateNameLists({ ...valid, ...change });
}

describe("approved v1 name lists", () => {
  it("pass validation", () => {
    expect(validateNameLists(nameListsV1)).toEqual([]);
  });

  it("have the approved sizes (24 × 48 × 48)", () => {
    expect(nameListsV1.titles).toHaveLength(24);
    expect(nameListsV1.givenNames).toHaveLength(48);
    expect(nameListsV1.epithets).toHaveLength(48);
  });

  it("produce 55,296 names, all matching the format and at most 41 characters", () => {
    let count = 0;
    let longest = 0;
    for (const t of nameListsV1.titles)
      for (const g of nameListsV1.givenNames)
        for (const e of nameListsV1.epithets) {
          const name = formatName(t, g, e);
          if (!NAME_PATTERN.test(name)) throw new Error(`bad format: ${name}`);
          longest = Math.max(longest, name.length);
          count++;
        }
    expect(count).toBe(55_296);
    expect(longest).toBe(41);
    expect(longest).toBeLessThanOrEqual(MAX_NAME_LENGTH);
  });
});

describe("name list validation catches", () => {
  it("duplicates within a list, ignoring case", () => {
    expect(problemsWith({ titles: ["Captain", "captain"] }).join()).toMatch(/duplicate/);
    expect(problemsWith({ givenNames: ["Vessa", "Vessa"] }).join()).toMatch(/duplicate/);
    expect(problemsWith({ epithets: ["Bold", "BOLD"] }).join()).toMatch(/duplicate/);
  });

  it.each<[string, Partial<NameLists>]>([
    ["titles vs given names", { givenNames: ["Captain", "Vessa"] }],
    ["titles vs epithets", { epithets: ["warden", "Bold"] }],
    ["given names vs epithets", { epithets: ["Ashveil", "Bold"] }],
  ])("overlap between %s", (_pair, change) => {
    expect(problemsWith(change).join()).toMatch(/appears in both/);
  });

  it.each([["Two Words"], ["lowercase"], ["Num8er"], ["Bad!"], [""], ["Tab\tbed"]])(
    "invalid characters in %j",
    (entry) => {
      expect(problemsWith({ epithets: [entry] }).join()).toMatch(/invalid characters/);
    }
  );

  it("blocklisted words as whole entries and as hyphenated parts", () => {
    expect(problemsWith({ givenNames: ["Gandalf"] }).join()).toMatch(/blocklist/);
    expect(problemsWith({ epithets: ["Dead-Eyed"] }).join()).toMatch(/blocklist word "dead"/);
  });

  it("does not flag words that merely contain a blocklisted word", () => {
    expect(problemsWith({ epithets: ["Thornless", "Stormless-Not"] }).join()).not.toMatch(
      /"thornless"|"thor"/
    );
    expect(problemsWith({ epithets: ["Thornless"] })).toEqual([]);
  });

  it("names longer than the maximum", () => {
    const long = {
      titles: ["Cartographer"],
      givenNames: ["Tamberlinnnnn"],
      epithets: ["Lantern-Bearer"],
    };
    expect(validateNameLists(long).join()).toMatch(/exceeds 42 characters/);
  });

  it("empty lists", () => {
    expect(problemsWith({ titles: [] }).join()).toMatch(/titles is empty/);
  });
});

describe("generateName", () => {
  it("picks the first entry of each list for the lowest draws", () => {
    const { rng, calls } = scriptedRandom([0, 0, 0]);
    expect(generateName(rng)).toBe("Captain Ashveil the Unbending");
    expect(calls).toEqual([
      [0, 24],
      [0, 48],
      [0, 48],
    ]);
  });

  it("picks the last entry of each list for the highest draws", () => {
    const { rng } = scriptedRandom([23, 47, 47]);
    expect(generateName(rng)).toBe("Artificer Delphy the Well-Meaning");
  });

  it("rejects out-of-range draws", () => {
    expect(() => generateName(scriptedRandom([24, 0, 0]).rng)).toThrow(RangeError);
  });
});
