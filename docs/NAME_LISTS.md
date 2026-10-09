# SpinDestiny — Character Name Lists

> **Status: approved by the owner on 2026-10-10 for Phase 2 implementation.** Not legally cleared:
> a trademark/franchise-conflict search is a required launch checklist item.
> Names never affect score, rarity or ranking, and are not part of the rules hash
> (ADR-019). Lists can be extended without a new rules version or season.

## Format

`{Title} {Given name} the {Epithet}`, for example _Captain Ashveil the Unbending_.

- Each part is picked uniformly at random with the same secure random source as the
  rest of the character.
- 24 titles × 48 given names × 48 epithets = **55,296** combinations. Names are not
  unique; the public character id tells characters apart.
- Shortest possible name: 19 characters. Longest: 41 (_Cartographer Tamberlin the
  Lantern-Bearer_). Tests enforce a 42-character maximum so the card layout stays
  predictable.
- Heroes and villains share the lists. Epithets were chosen to read naturally for
  either side.

## Titles (24)

All gender-neutral roles.

Captain, Warden, Seeker, Keeper, Ranger, Herald, Sentinel, Marshal, Envoy, Scout,
Archivist, Pilgrim, Duelist, Alchemist, Tinker, Navigator, Courier, Magister,
Lamplighter, Cartographer, Wayfarer, Steward, Watcher, Artificer

## Given names (48)

Invented or uncommon names, chosen to sound fantasy-appropriate without belonging to a
known character.

Ashveil, Vessa, Brannoc, Celwyn, Dravik, Ferrah, Iskarra, Jorvath, Kaelith, Lunessa,
Mirelle, Nothwen, Orrick, Quillon, Rhosk, Sabeth, Tovric, Ulvane, Varek, Wrenna,
Yselle, Zorvin, Bryndle, Calder, Dovra, Emberlin, Fennick, Grisolde, Hollin, Ithra,
Jessamy, Kestrel, Lorvan, Morrow, Nyrelle, Ostrin, Prewitt, Quenna, Roskin, Sorrel,
Tamberlin, Ulla, Vintra, Wystan, Yorna, Zephra, Corvane, Delphy

## Epithets (48)

Unbending, Patient, Lantern-Bearer, Twice-Lucky, Restless, Unlikely, Bold, Late,
Ever-Hungry, Moth-Friend, Bright, Grim, Glimmering, Wanderer, Stubborn, Far-Seeing,
Iron-Booted, Soft-Spoken, Unready, Thrice-Warned, Ember-Hearted, Salt-Kissed, Mapless,
Sleepless, Unremembered, Long-Shadowed, Kettle-Brave, Bellringer, Riddle-Keeper,
Tidewise, Copper-Tongued, Stargazer, Untamed, Last-to-Leave, Pebble-Counter, Thornless,
Grudge-Keeper, Weathered, Cunning, Scheming, Gloom-Crowned, Quiet, Sharp-Eared,
Overprepared, Unimpressed, Fog-Footed, Ash-Cloaked, Well-Meaning

## Content standards

Every entry must be:

- **Original:** not a known character, alias or catchphrase from a comic, film, game,
  book or TV franchise, and not a real public figure.
- **Broad-audience:** no profanity, slurs, sexual content, gore, real-world violence,
  religious or political references, or words that mock groups of people.
- **Combinable:** safe in every combination, since all 55,296 can occur.
- **Plain characters:** letters, spaces, hyphens and apostrophes only.

## How originality was checked, and its limits

The lists were drafted and checked against well-known franchise names from memory.
Candidates were dropped for resembling existing characters (for example Eskel, Garrow,
Merrin, Perrin, Oracle, Raven and Storm) or famous phrases (for example "Mostly
Harmless"). **No trademark or database search has been run.** Before launch, each given
name and title–epithet pairing that could read as a brand should get a quick search.
This is a required item in `LAUNCH_CHECKLIST.md` and `LEGAL_COMPLIANCE_CHECKLIST.md`.
Passing the automated blocklist test does not mean a name is legally cleared.

Some given names are real but uncommon personal names (Calder, Jessamy, Kestrel, Sorrel,
Ulla, Wystan, Prewitt). They are generic words or names, not references to people.

## Extending the lists

1. Add entries to the name-list module (planned: `src/lib/generation/names.ts`).
2. Run the tests. They check:
   - duplicates within each list, and overlaps between titles/given names,
     titles/epithets and given names/epithets (case-insensitive);
   - permitted characters per entry (`^[A-Z][A-Za-z'-]*$`) and the generated name format;
   - that the longest possible generated name is at most 42 characters;
   - a review blocklist of disallowed words (franchise names and unsuitable terms),
     matched against whole entries and hyphen-separated parts.
3. Record the addition here.

No rules version, season or migration is needed, and existing characters keep the names
they were given. Removing an entry does not rename existing characters. A character
whose name must change for moderation reasons is handled by moderation (Phase 6), not
by editing the lists.
