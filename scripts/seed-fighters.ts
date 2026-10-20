for (const file of [".env.local", ".env"]) { try { process.loadEnvFile(file); } catch {} }
import { randomBytes, createHash } from "node:crypto";
import { getDb } from "../src/lib/db";
import { CURRENT_RULES } from "../src/lib/generation/rules";
import { rulesHash } from "../src/lib/generation/rules-hash";

async function main() {
  const db = getDb();
  const hash = rulesHash(CURRENT_RULES);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 86400 * 1000);

  const fighters = [
    {
      id: "00000000hero",
      name: "Captain Ashveil",
      playerName: "Geetesh",
      alignment: "HERO" as const,
      strength: 78,
      speed: 65,
      intelligence: 58,
      durability: 82,
      stamina: 74,
      luck: 60,
      powerId: "ember-touch",
      abilityId: "night-sight",
      weaponId: "rusty-dagger",
      companionId: "grumpy-cat",
      statTotal: 417,
      traitBonus: 30,
      score: 447,
      rarity: "EPIC" as const,
    },
    {
      id: "00000000star",
      name: "Solaris the Dawnblade",
      playerName: "Astra",
      alignment: "HERO" as const,
      strength: 88,
      speed: 92,
      intelligence: 70,
      durability: 60,
      stamina: 80,
      luck: 75,
      powerId: "ember-touch",
      abilityId: "night-sight",
      weaponId: "rusty-dagger",
      companionId: "grumpy-cat",
      statTotal: 465,
      traitBonus: 40,
      score: 505,
      rarity: "LEGENDARY" as const,
    },
    {
      id: "00000000iron",
      name: "Ironclad Vanguard",
      playerName: "Sentinel",
      alignment: "HERO" as const,
      strength: 70,
      speed: 45,
      intelligence: 55,
      durability: 98,
      stamina: 90,
      luck: 50,
      powerId: "ember-touch",
      abilityId: "night-sight",
      weaponId: "rusty-dagger",
      companionId: "grumpy-cat",
      statTotal: 408,
      traitBonus: 20,
      score: 428,
      rarity: "RARE" as const,
    },
    {
      id: "00000000vill",
      name: "Magister Sorrel",
      playerName: "Malice",
      alignment: "VILLAIN" as const,
      strength: 62,
      speed: 55,
      intelligence: 95,
      durability: 68,
      stamina: 60,
      luck: 70,
      powerId: "ember-touch",
      abilityId: "night-sight",
      weaponId: "rusty-dagger",
      companionId: "grumpy-cat",
      statTotal: 410,
      traitBonus: 30,
      score: 440,
      rarity: "EPIC" as const,
    },
    {
      id: "00000000dred",
      name: "Dreadlord Malakor",
      playerName: "Shadow",
      alignment: "VILLAIN" as const,
      strength: 95,
      speed: 70,
      intelligence: 75,
      durability: 85,
      stamina: 82,
      luck: 55,
      powerId: "ember-touch",
      abilityId: "night-sight",
      weaponId: "rusty-dagger",
      companionId: "grumpy-cat",
      statTotal: 462,
      traitBonus: 40,
      score: 502,
      rarity: "LEGENDARY" as const,
    },
    {
      id: "00000000bans",
      name: "Banshee Queen Vesper",
      playerName: "Specter",
      alignment: "VILLAIN" as const,
      strength: 50,
      speed: 85,
      intelligence: 80,
      durability: 55,
      stamina: 65,
      luck: 88,
      powerId: "ember-touch",
      abilityId: "night-sight",
      weaponId: "rusty-dagger",
      companionId: "grumpy-cat",
      statTotal: 423,
      traitBonus: 20,
      score: 443,
      rarity: "RARE" as const,
    },
  ];

  for (const f of fighters) {
    const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");
    const session = await db.generationSession.create({
      data: {
        tokenHash,
        status: "COMPLETED",
        revealed: ["power", "ability", "weapon", "companion", "strength", "speed", "intelligence", "durability", "stamina", "luck", "alignment"],
        createdAt: now,
        expiresAt,
        completedAt: now,
      },
    });

    await db.character.upsert({
      where: { id: f.id },
      create: {
        id: f.id,
        sessionId: session.id,
        name: f.name,
        playerName: f.playerName,
        alignment: f.alignment,
        strength: f.strength,
        speed: f.speed,
        intelligence: f.intelligence,
        durability: f.durability,
        stamina: f.stamina,
        luck: f.luck,
        powerId: f.powerId,
        abilityId: f.abilityId,
        weaponId: f.weaponId,
        companionId: f.companionId,
        statTotal: f.statTotal,
        traitBonus: f.traitBonus,
        score: f.score,
        rarity: f.rarity,
        rulesVersion: CURRENT_RULES.version,
        rulesHash: hash,
        season: 1,
        createdAt: now,
        completedAt: now,
      },
      update: {},
    });
    console.log(`Seeded fighter: ${f.name} (${f.alignment}) [${f.id}]`);
  }

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
