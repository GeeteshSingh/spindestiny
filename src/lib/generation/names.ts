import { drawInt, type RandomSource } from "./random";

/**
 * Character name word lists, approved 2026-10-10 (docs/NAME_LISTS.md).
 * Names never affect score, rarity or rank and are not part of the rules hash,
 * so entries can be added without a new rules version. Not legally cleared:
 * see the trademark search item in docs/LAUNCH_CHECKLIST.md.
 */
export type NameLists = {
  readonly titles: readonly string[];
  readonly givenNames: readonly string[];
  readonly epithets: readonly string[];
};

export const MAX_NAME_LENGTH = 42;

/** One list entry: starts with a capital; letters, hyphens and apostrophes only. */
export const NAME_ENTRY_PATTERN = /^[A-Z][A-Za-z'-]*$/;
/** A full generated name: `{Title} {Given name} the {Epithet}`. */
export const NAME_PATTERN = /^[A-Z][A-Za-z'-]* [A-Z][A-Za-z'-]* the [A-Z][A-Za-z'-]*$/;

/**
 * Review blocklist, matched case-insensitively against whole entries and their
 * hyphen-separated parts. Covers well-known franchise names and words unsuitable
 * for a broad audience. Passing it does not mean a name is legally cleared.
 */
// prettier-ignore
export const NAME_BLOCKLIST: readonly string[] = [
  // Franchise characters, places and aliases
  "avenger", "batman", "deadpool", "eskel", "frodo", "gandalf", "garrow", "geralt", "goku",
  "hogwarts", "hulk", "jedi", "joker", "kratos", "loki", "mario", "marvel", "merrin",
  "naruto", "oracle", "perrin", "pikachu", "pokemon", "potter", "raven", "sauron", "sith",
  "skywalker", "spider", "storm", "superman", "thanos", "thor", "vader", "voldemort",
  "wolverine", "zelda",
  // Unsuitable for a broad audience
  "blood", "bloody", "bomb", "dead", "death", "die", "drug", "drunk", "gun", "hate", "kill",
  "killer", "murder", "nazi", "porn", "sex", "sexy", "slave", "suicide", "terror",
];

// prettier-ignore
export const nameListsV1: NameLists = {
  titles: [
    "Captain", "Warden", "Seeker", "Keeper", "Ranger", "Herald", "Sentinel", "Marshal",
    "Envoy", "Scout", "Archivist", "Pilgrim", "Duelist", "Alchemist", "Tinker", "Navigator",
    "Courier", "Magister", "Lamplighter", "Cartographer", "Wayfarer", "Steward", "Watcher",
    "Artificer",
  ],
  givenNames: [
    "Ashveil", "Vessa", "Brannoc", "Celwyn", "Dravik", "Ferrah", "Iskarra", "Jorvath",
    "Kaelith", "Lunessa", "Mirelle", "Nothwen", "Orrick", "Quillon", "Rhosk", "Sabeth",
    "Tovric", "Ulvane", "Varek", "Wrenna", "Yselle", "Zorvin", "Bryndle", "Calder", "Dovra",
    "Emberlin", "Fennick", "Grisolde", "Hollin", "Ithra", "Jessamy", "Kestrel", "Lorvan",
    "Morrow", "Nyrelle", "Ostrin", "Prewitt", "Quenna", "Roskin", "Sorrel", "Tamberlin",
    "Ulla", "Vintra", "Wystan", "Yorna", "Zephra", "Corvane", "Delphy",
  ],
  epithets: [
    "Unbending", "Patient", "Lantern-Bearer", "Twice-Lucky", "Restless", "Unlikely", "Bold",
    "Late", "Ever-Hungry", "Moth-Friend", "Bright", "Grim", "Glimmering", "Wanderer",
    "Stubborn", "Far-Seeing", "Iron-Booted", "Soft-Spoken", "Unready", "Thrice-Warned",
    "Ember-Hearted", "Salt-Kissed", "Mapless", "Sleepless", "Unremembered", "Long-Shadowed",
    "Kettle-Brave", "Bellringer", "Riddle-Keeper", "Tidewise", "Copper-Tongued", "Stargazer",
    "Untamed", "Last-to-Leave", "Pebble-Counter", "Thornless", "Grudge-Keeper", "Weathered",
    "Cunning", "Scheming", "Gloom-Crowned", "Quiet", "Sharp-Eared", "Overprepared",
    "Unimpressed", "Fog-Footed", "Ash-Cloaked", "Well-Meaning",
  ],
};

export function formatName(title: string, givenName: string, epithet: string): string {
  return `${title} ${givenName} the ${epithet}`;
}

function longest(list: readonly string[]): string {
  return list.reduce((a, b) => (b.length > a.length ? b : a), "");
}

/** Returns every problem with the lists; an empty array means they are valid. */
export function validateNameLists(
  lists: NameLists,
  blocklist: readonly string[] = NAME_BLOCKLIST
): string[] {
  const problems: string[] = [];
  const named = [
    ["titles", lists.titles],
    ["givenNames", lists.givenNames],
    ["epithets", lists.epithets],
  ] as const;
  const blocked = new Set(blocklist.map((w) => w.toLowerCase()));

  for (const [name, list] of named) {
    if (list.length === 0) problems.push(`${name} is empty`);
    const seen = new Set<string>();
    for (const entry of list) {
      if (!NAME_ENTRY_PATTERN.test(entry))
        problems.push(`${name}: "${entry}" has invalid characters`);
      const key = entry.toLowerCase();
      if (seen.has(key)) problems.push(`${name}: duplicate "${entry}"`);
      seen.add(key);
      for (const part of [key, ...key.split("-")]) {
        if (blocked.has(part))
          problems.push(`${name}: "${entry}" matches blocklist word "${part}"`);
      }
    }
  }

  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      const [nameA, listA] = named[i]!;
      const [nameB, listB] = named[j]!;
      const inB = new Set(listB.map((e) => e.toLowerCase()));
      for (const entry of listA) {
        if (inB.has(entry.toLowerCase()))
          problems.push(`"${entry}" appears in both ${nameA} and ${nameB}`);
      }
    }
  }

  const longestName = formatName(
    longest(lists.titles),
    longest(lists.givenNames),
    longest(lists.epithets)
  );
  if (longestName.length > MAX_NAME_LENGTH) {
    problems.push(`longest possible name "${longestName}" exceeds ${MAX_NAME_LENGTH} characters`);
  }
  return problems;
}

/** Picks each part uniformly: title, then given name, then epithet. */
export function generateName(rng: RandomSource, lists: NameLists = nameListsV1): string {
  const pick = (list: readonly string[]) => list[drawInt(rng, 0, list.length)]!;
  return formatName(pick(lists.titles), pick(lists.givenNames), pick(lists.epithets));
}

const v1Problems = validateNameLists(nameListsV1);
if (v1Problems.length > 0) {
  throw new Error(`Invalid name lists:\n${v1Problems.join("\n")}`);
}
