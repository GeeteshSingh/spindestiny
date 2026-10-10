import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReelFrame, spinProgress } from "@/components/reel-video/reel-frame";
import { rulesForVersion } from "@/lib/generation/rules";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { replayEvents } from "@/lib/reels/events";
import { selectReelReactions } from "@/lib/reels/reactions";
import { buildReelScript, reelTimeline, type Scene } from "@/lib/reels/script";
import { findCharacter, eventRows } from "../../helpers/reel-fixtures";

const character = findCharacter(rulesV2, (c) => c.alignment === "ANTIHERO", {
  antiheroPath: "SAVE",
});
const replay = replayEvents(eventRows(character), rulesForVersion);
if (!replay.ok) throw new Error(replay.reason);
const script = buildReelScript(
  rulesV2,
  replay.character,
  selectReelReactions(replay.character, []),
  {
    site: "spindestiny.example",
  }
);
const timeline = reelTimeline(script);
const scene = <K extends Scene["kind"]>(kind: K, index = 0) =>
  timeline.scenes.filter((s) => s.kind === kind)[index] as Extract<Scene, { kind: K }>;

describe("ReelFrame (Phase 12)", () => {
  it("opens with the hook and no result", () => {
    render(<ReelFrame script={script} frame={20} />);
    expect(screen.getByTestId("hook")).toHaveTextContent(script.hook);
    expect(screen.queryByTestId("caption")).toBeNull();
    expect(document.body.textContent).not.toContain(script.name);
  });

  it("spins, then lands on the recorded result with its reaction", () => {
    const first = scene("reveal");
    const { unmount } = render(<ReelFrame script={script} frame={first.from + 5} />);
    expect(screen.queryByTestId("caption")).toBeNull();
    unmount();
    render(<ReelFrame script={script} frame={first.from + first.spin + 12} />);
    expect(screen.getByTestId("caption")).toHaveTextContent(script.reveals[0]!.reaction);
    expect(screen.getAllByText(script.reveals[0]!.display).length).toBeGreaterThan(0);
  });

  it("builds up the character as wheels land", () => {
    const sixth = scene("reveal", 6); // after the six stats
    render(<ReelFrame script={script} frame={sixth.from + 1} />);
    const build = screen.getByTestId("build");
    for (const s of script.stats) expect(build).toHaveTextContent(`${s.label}${s.value}`);
  });

  it("shows the Antihero's recorded choice", () => {
    render(<ReelFrame script={script} frame={scene("path").from + 30} />);
    expect(screen.getByTestId("path")).toHaveTextContent("Save Mankind");
  });

  it("shows the full, correct character card", () => {
    render(<ReelFrame script={script} frame={scene("card").from + 100} />);
    const card = screen.getByTestId("card");
    expect(card).toHaveTextContent(script.name);
    expect(card).toHaveTextContent(String(character.score));
    for (const s of script.stats) expect(card).toHaveTextContent(String(s.value));
    for (const t of script.traits) expect(card).toHaveTextContent(t.value);
  });

  it("ends with the verdict and the closing card", () => {
    render(<ReelFrame script={script} frame={scene("verdict").from + 90} />);
    for (const line of script.verdict)
      expect(screen.getByTestId("verdict")).toHaveTextContent(line);
  });

  it("closing card names the site", () => {
    render(<ReelFrame script={script} frame={timeline.durationInFrames - 1} />);
    expect(document.body.textContent).toContain("spindestiny.example");
  });

  it("is deterministic: the same frame renders identically", () => {
    for (const f of [0, 77, 400, timeline.durationInFrames - 10]) {
      expect(renderToStaticMarkup(<ReelFrame script={script} frame={f} />)).toBe(
        renderToStaticMarkup(<ReelFrame script={script} frame={f} />)
      );
    }
  });

  it("spin easing starts at 0, ends at 1 and never goes backwards", () => {
    let last = 0;
    for (let i = 0; i <= 100; i++) {
      const p = spinProgress(i / 100);
      expect(p).toBeGreaterThanOrEqual(last - 1e-9);
      last = p;
    }
    expect(spinProgress(0)).toBeCloseTo(0, 5);
    expect(spinProgress(1)).toBeCloseTo(1, 5);
  });
});
