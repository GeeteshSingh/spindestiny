import {
  REEL_HOOKS,
  REEL_REACTION_RULES,
  REEL_REACTION_THRESHOLDS,
  REEL_VERDICT_FALLBACKS,
  type ReactionTemplate,
  type ReelReactionRule,
  type ReelReactionThresholds,
} from "@/config/reel-reactions";
import type { StatId } from "@/lib/generation/rules-schema";
import type { ReplayedCharacter } from "./events";

/**
 * Deterministic reaction engine for reels (Phase 12, ADR-031).
 *
 * Same facts + same history → same lines. Rules are matched against the replayed
 * character, ranked by priority (then id), and each picks a template starting at a
 * position derived from the character id. Templates used by recent reels are skipped
 * while an alternative exists (cooldown), so a run of reels doesn't repeat itself.
 */

export type ChosenReaction = { id: string; ruleId: string; text: string };

type Trigger = (c: ReplayedCharacter, t: ReelReactionThresholds) => boolean;

const values = (c: ReplayedCharacter) => Object.values(c.stats);
const stat = (c: ReplayedCharacter, id: StatId) => c.stats[id];

export const TRIGGERS: Record<string, Trigger> = {
  overpowered: (c) => c.rarity === "legendary",
  legendary_pet_weak_stats: (c, t) =>
    (c.traits.companion.tier === "legendary" || c.traits.companion.tier === "rare") &&
    c.statTotal <= t.weakTotal + 60,
  strong_stats_terrible_weapon: (c, t) =>
    c.statTotal >= t.strongTotal && c.traits.weapon.tier === "common",
  extremely_weak: (c, t) => c.statTotal <= t.weakTotal,
  glass_cannon: (c, t) => stat(c, "strength") >= t.highStat && stat(c, "durability") <= t.lowStat,
  genius_unlucky: (c, t) => stat(c, "intelligence") >= t.highStat && stat(c, "luck") <= t.lowStat,
  sprinter: (c, t) => stat(c, "speed") >= t.highStat && stat(c, "stamina") <= t.lowStat,
  extremely_fast: (c, t) => stat(c, "speed") >= t.highStat + 4,
  high_strength: (c, t) => stat(c, "strength") >= t.highStat,
  very_low_luck: (c, t) => stat(c, "luck") <= t.lowStat,
  balanced: (c, t) => Math.max(...values(c)) - Math.min(...values(c)) <= t.balancedSpread,
  antihero_destroy: (c) => c.antiheroPath === "destroy",
  antihero_save: (c) => c.antiheroPath === "save",
  villain: (c) => c.alignment === "villain",
  hero: (c) => c.alignment === "hero",
};

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const RARITY_LABEL: Record<string, string> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

export function fillTemplate(text: string, c: ReplayedCharacter): string {
  const vars: Record<string, string> = {
    name: c.name,
    power: c.traits.power.label,
    ability: c.traits.ability.label,
    weapon: c.traits.weapon.label,
    companion: c.traits.companion.label,
    score: String(c.score),
    rarity: RARITY_LABEL[c.rarity] ?? c.rarity,
    ...Object.fromEntries(Object.entries(c.stats).map(([k, v]) => [k, String(v)])),
  };
  return text.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match);
}

function pickTemplate(
  templates: ReactionTemplate[],
  seed: string,
  cooldown: ReadonlySet<string>,
  used: ReadonlySet<string>
): ReactionTemplate | null {
  if (templates.length === 0) return null;
  const start = hash(seed) % templates.length;
  const rotated = templates.map((_, i) => templates[(start + i) % templates.length]!);
  return (
    rotated.find((t) => !cooldown.has(t.id) && !used.has(t.id)) ??
    rotated.find((t) => !used.has(t.id)) ??
    null
  );
}

export function matchingRules(
  c: ReplayedCharacter,
  thresholds: ReelReactionThresholds = REEL_REACTION_THRESHOLDS,
  rules: ReelReactionRule[] = REEL_REACTION_RULES
): ReelReactionRule[] {
  return rules
    .filter((rule) => TRIGGERS[rule.id]?.(c, thresholds) ?? false)
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
}

export type ReelReactions = { hook: ChosenReaction; verdict: ChosenReaction[] };

/**
 * The hook (never a spoiler) and up to `maxVerdicts` verdict lines from different
 * categories. `recent` holds the template ids of each recent reel, newest reel first.
 */
export function selectReelReactions(
  c: ReplayedCharacter,
  recent: readonly (readonly string[])[],
  options: {
    thresholds?: ReelReactionThresholds;
    rules?: ReelReactionRule[];
    maxVerdicts?: number;
  } = {}
): ReelReactions {
  const thresholds = options.thresholds ?? REEL_REACTION_THRESHOLDS;
  const cooldown = new Set(recent.slice(0, thresholds.cooldownReels).flat());
  const used = new Set<string>();
  const choose = (ruleId: string, templates: ReactionTemplate[]): ChosenReaction | null => {
    const template = pickTemplate(templates, `${c.characterId}:${ruleId}`, cooldown, used);
    if (!template) return null;
    used.add(template.id);
    return { id: template.id, ruleId, text: fillTemplate(template.text, c) };
  };

  const hook = choose("hook", REEL_HOOKS)!;
  const verdict: ChosenReaction[] = [];
  const categories = new Set<string>();
  for (const rule of matchingRules(c, thresholds, options.rules)) {
    if (verdict.length >= (options.maxVerdicts ?? 2)) break;
    if (categories.has(rule.category)) continue;
    const chosen = choose(rule.id, rule.templates);
    if (chosen) {
      verdict.push(chosen);
      categories.add(rule.category);
    }
  }
  if (verdict.length === 0) verdict.push(choose("fallback", REEL_VERDICT_FALLBACKS)!);
  return { hook, verdict };
}

// --- Optional AI commentary (off by default) ---------------------------------

/**
 * An optional commentary provider (e.g. an LLM behind the AI Gateway). Not configured
 * by default; reels never need it. Output is accepted only if it passes `validComment`
 * within the timeout, otherwise the deterministic template line is kept. Whatever is
 * accepted is frozen into the render script, so re-renders are reproducible.
 */
export interface CommentaryProvider {
  readonly id: string;
  comment(
    input: { character: ReplayedCharacter; fallback: string },
    signal: AbortSignal
  ): Promise<string>;
}

export const COMMENT_MAX_LENGTH = 90;
const BLOCKED = /https?:|www\.|@|#|\b(kill yourself|suicide|nazi|slur)\b/i;

/** One printable line, short, no links, mentions, hashtags or obviously unsafe words. */
export function validComment(text: unknown): text is string {
  if (typeof text !== "string") return false;
  const trimmed = text.trim();
  return (
    trimmed.length >= 3 &&
    trimmed.length <= COMMENT_MAX_LENGTH &&
    !/[\u0000-\u001f\u007f]/.test(trimmed) &&
    !BLOCKED.test(trimmed)
  );
}

export async function withCommentary(
  provider: CommentaryProvider | null,
  character: ReplayedCharacter,
  fallback: ChosenReaction,
  timeoutMs = 3000
): Promise<ChosenReaction & { source: "template" | "provider" }> {
  if (!provider) return { ...fallback, source: "template" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const text = await Promise.race([
      provider.comment({ character, fallback: fallback.text }, controller.signal),
      new Promise<never>((_, reject) =>
        controller.signal.addEventListener("abort", () => reject(new Error("timeout")))
      ),
    ]);
    if (validComment(text))
      return {
        id: `ai:${provider.id}`,
        ruleId: fallback.ruleId,
        text: text.trim(),
        source: "provider",
      };
  } catch {
    // Timeout or provider failure: keep the template line.
  } finally {
    clearTimeout(timer);
  }
  return { ...fallback, source: "template" };
}
