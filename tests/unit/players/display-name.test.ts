import { describe, expect, it } from "vitest";
import { checkDisplayName } from "@/lib/players/display-name";

describe("checkDisplayName (ADR-036)", () => {
  it.each([
    ["Ravi", "Ravi"],
    ["  Ana   María  ", "Ana María"],
    ["O'Neil", "O'Neil"],
    ["x_x", "x_x"],
    ["Player 1", "Player 1"],
    ["आरव", "आरव"],
    ["Ｗｉｄｅ", "Wide"],
    ["Essex", "Essex"],
    ["Cassandra", "Cassandra"],
    ["Mod Squad Rules", "Mod Squad Rules"],
  ])("accepts %j as %j", (raw, name) => {
    expect(checkDisplayName(raw)).toEqual({ ok: true, name });
  });

  it.each([
    [undefined, "missing"],
    [42, "missing"],
    ["   ", "missing"],
    ["a", "length"],
    ["a".repeat(25), "length"],
    ["<script>", "characters"],
    ["-dash", "characters"],
    ["dot.", "characters"],
    ["emoji 😀", "characters"],
    ["Admin", "blocked"],
    ["SpinDestiny", "blocked"],
    ["the mod", "blocked"],
    ["fuck", "blocked"],
    ["F.U.C.K", "blocked"],
    ["sh1t head", "blocked"],
    ["big ass", "blocked"],
    ["chutiya", "blocked"],
  ])("rejects %j (%s)", (raw, problem) => {
    expect(checkDisplayName(raw)).toEqual({ ok: false, problem });
  });
});
