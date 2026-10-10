// @vitest-environment node
import type { SpinEvent } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { rulesForVersion } from "@/lib/generation/rules";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { matchesStoredCharacter, replayEvents } from "@/lib/reels/events";
import { revealOrder } from "@/lib/sessions/view";
import { characterRow, eventRows, findCharacter } from "../../helpers/reel-fixtures";

const replay = (events: SpinEvent[]) => replayEvents(events, rulesForVersion);
const withOutcome = (event: SpinEvent, outcome: object): SpinEvent => ({
  ...event,
  outcome: outcome as SpinEvent["outcome"],
});

describe("event replay recreates the stored character (Phase 12)", () => {
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))("seed %i (rules v2)", (seed) => {
    const character = characterRow(rulesV2, seed);
    const result = replay(eventRows(character));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(matchesStoredCharacter(result.character, character)).toBe(true);
    expect(result.character.reveals.map((r) => r.wheel)).toEqual(revealOrder(rulesV2));
  });

  it("covers every alignment, including both Antihero paths", () => {
    for (const alignment of ["HERO", "VILLAIN", "ANTIHERO"] as const) {
      const c = findCharacter(rulesV2, (x) => x.alignment === alignment);
      expect(replay(eventRows(c)).ok).toBe(true);
    }
    const destroyer = findCharacter(rulesV2, (x) => x.alignment === "ANTIHERO", {
      antiheroPath: "DESTROY",
    });
    const result = replay(eventRows(destroyer));
    expect(result.ok && result.character.antiheroPath).toBe("destroy");
  });

  it("accepts rules v1 logs in any reveal order (v1 had no fixed order)", () => {
    const c = characterRow(rulesV1, 3);
    const shuffled = [...revealOrder(rulesV1)].reverse();
    const result = replay(eventRows(c, shuffled));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.character.reveals[0]!.wheel).toBe("alignment");
  });

  it("ignores render and reaction events interleaved in the log", () => {
    const c = characterRow(rulesV2, 9);
    const events = eventRows(c);
    const extra: SpinEvent = {
      ...events[0]!,
      id: "00000000-0000-4000-8000-0000000000ff",
      seq: events.length + 1,
      type: "VIDEO_RENDER_REQUESTED",
      dedupeKey: "render:x:1:requested",
      outcome: { renderId: "x" },
    };
    expect(replay([...events, extra]).ok).toBe(true);
  });
});

describe("event replay fails closed", () => {
  const c = findCharacter(rulesV2, (x) => x.alignment === "HERO");
  const base = () => eventRows(c);

  it("rejects an empty log, a gap and a log not starting with GENERATION_STARTED", () => {
    expect(replay([])).toEqual({ ok: false, reason: "no_events" });
    const gap = base().filter((e) => e.seq !== 3);
    expect(replay(gap)).toEqual({ ok: false, reason: "sequence_gap" });
    const noStart = base()
      .slice(1)
      .map((e, i) => ({ ...e, seq: i + 1 }));
    expect(replay(noStart)).toEqual({ ok: false, reason: "missing_start" });
  });

  it("rejects out-of-order reveals for rules v2", () => {
    const order = revealOrder(rulesV2);
    const swapped = [order[1]!, order[0]!, ...order.slice(2)];
    expect(replay(eventRows(c, swapped))).toEqual({ ok: false, reason: "out_of_order" });
  });

  it("rejects a tampered stat, trait tier or alignment", () => {
    const events = base();
    const stat = events.find((e) => e.wheel === "strength")!;
    const value = (stat.outcome as { value: number }).value;
    const tampered = events.map((e) =>
      e === stat
        ? withOutcome(e, { kind: "stat", value: value === 100 ? 99 : value + 1, band: "x" })
        : e
    );
    expect(replay(tampered)).toEqual({ ok: false, reason: "invalid_stat" });

    const trait = events.find((e) => e.wheel === "weapon")!;
    const tier = (trait.outcome as { tier: string }).tier === "common" ? "legendary" : "common";
    expect(
      replay(
        events.map((e) => (e === trait ? withOutcome(e, { ...(e.outcome as object), tier }) : e))
      )
    ).toEqual({ ok: false, reason: "invalid_trait" });

    const alignment = events.find((e) => e.wheel === "alignment")!;
    expect(
      replay(
        events.map((e) =>
          e === alignment ? withOutcome(e, { kind: "alignment", alignment: "villain" }) : e
        )
      )
    ).toEqual({ ok: false, reason: "completion_mismatch" });
  });

  it("rejects a completion record that disagrees with the reveals", () => {
    const events = base();
    const last = events.at(-1)!;
    const outcome = {
      ...(last.outcome as object),
      score: (last.outcome as { score: number }).score + 1,
    };
    expect(replay([...events.slice(0, -1), withOutcome(last, outcome)])).toEqual({
      ok: false,
      reason: "completion_mismatch",
    });
  });

  it("rejects incomplete logs, duplicate reveals and a different rules hash", () => {
    expect(replay(base().slice(0, -1))).toEqual({ ok: false, reason: "not_completed" });
    const events = base();
    const dup = events.map((e) => (e.wheel === "speed" ? { ...e, wheel: "strength" } : e));
    expect(replay(dup)).toEqual({ ok: false, reason: "duplicate_reveal" });
    const hash = events.map((e, i) =>
      i === 0 ? withOutcome(e, { name: c.name, rulesHash: "0".repeat(64) }) : e
    );
    expect(replay(hash)).toEqual({ ok: false, reason: "rules_hash_mismatch" });
  });

  it("requires the Antihero path before completion, and only for Antiheroes", () => {
    const antihero = findCharacter(rulesV2, (x) => x.alignment === "ANTIHERO");
    const events = eventRows(antihero).filter((e) => e.type !== "ANTIHERO_PATH_CHOSEN");
    const renumbered = events.map((e, i) => ({ ...e, seq: i + 1 }));
    expect(replay(renumbered).ok).toBe(false);
  });

  it("matchesStoredCharacter spots any difference from the database row", () => {
    const result = replay(base());
    if (!result.ok) throw new Error(result.reason);
    expect(
      matchesStoredCharacter(result.character, { ...c, luck: c.luck === 1 ? 2 : c.luck - 1 })
    ).toBe(false);
    expect(matchesStoredCharacter(result.character, { ...c, id: "zzzzzzzzzzzz" })).toBe(false);
  });

  it("stores no visitor data in any payload", () => {
    const text = JSON.stringify(
      eventRows(findCharacter(rulesV2, (x) => x.alignment === "ANTIHERO")),
      (_k, v) => (typeof v === "bigint" ? Number(v) : v)
    );
    expect(text).not.toMatch(/token|ip"|userAgent|cookie|email/i);
  });
});
