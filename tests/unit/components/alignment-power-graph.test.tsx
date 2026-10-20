// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AlignmentPowerGraph } from "@/components/leaderboard/alignment-power-graph";
import type { RealmPowerMeasure } from "@/lib/leaderboard/power-measure";

const mockPower: RealmPowerMeasure = {
  hero: {
    alignment: "hero",
    totalScore: 1380,
    averageScore: 460,
    characterCount: 3,
    percentage: 40.2,
  },
  villain: {
    alignment: "villain",
    totalScore: 1824,
    averageScore: 456,
    characterCount: 4,
    percentage: 53.1,
  },
  antihero: {
    alignment: "antihero",
    totalScore: 231,
    averageScore: 231,
    characterCount: 1,
    percentage: 6.7,
  },
  totalRealmScore: 3435,
  totalCharacters: 8,
};

describe("AlignmentPowerGraph", () => {
  it("renders Overall Power Measure section heading and total realm power", () => {
    render(<AlignmentPowerGraph power={mockPower} />);

    expect(screen.getByRole("heading", { name: "Overall Power Measure" })).toBeInTheDocument();
    expect(screen.getByText("3,435 pts")).toBeInTheDocument();
    expect(screen.getByText("(8 champions)")).toBeInTheDocument();
  });

  it("renders three bars: Hero, Villain, and Antihero (which is in grey and blends with hero and villain)", () => {
    render(<AlignmentPowerGraph power={mockPower} />);

    const heroBar = screen.getByTestId("hero-power-bar");
    const antiheroBar = screen.getByTestId("antihero-power-bar");
    const villainBar = screen.getByTestId("villain-power-bar");

    expect(heroBar).toBeInTheDocument();
    expect(antiheroBar).toBeInTheDocument();
    expect(villainBar).toBeInTheDocument();

    // Hero metrics
    expect(heroBar).toHaveTextContent("Hero Power");
    expect(heroBar).toHaveTextContent("40.2%");
    expect(heroBar).toHaveTextContent("1,380 pts");
    expect(heroBar).toHaveTextContent("460 avg score · 3 champions");

    // Antihero metrics & grey blend styling
    expect(antiheroBar).toHaveTextContent("Antihero Power");
    expect(antiheroBar).toHaveTextContent("6.7%");
    expect(antiheroBar).toHaveTextContent("231 pts");
    expect(antiheroBar).toHaveTextContent("Grey Path · Blends Light & Shadow");

    // Villain metrics
    expect(villainBar).toHaveTextContent("Villain Power");
    expect(villainBar).toHaveTextContent("53.1%");
    expect(villainBar).toHaveTextContent("1,824 pts");
    expect(villainBar).toHaveTextContent("456 avg score · 4 champions");
  });

  it("renders unified continuous distribution spectrum bar", () => {
    render(<AlignmentPowerGraph power={mockPower} />);

    const spectrum = screen.getByRole("region", { name: "Alignment power distribution spectrum" });
    expect(spectrum).toBeInTheDocument();
  });

  it("handles empty power states gracefully", () => {
    const emptyPower: RealmPowerMeasure = {
      hero: { alignment: "hero", totalScore: 0, averageScore: 0, characterCount: 0, percentage: 0 },
      villain: { alignment: "villain", totalScore: 0, averageScore: 0, characterCount: 0, percentage: 0 },
      antihero: { alignment: "antihero", totalScore: 0, averageScore: 0, characterCount: 0, percentage: 0 },
      totalRealmScore: 0,
      totalCharacters: 0,
    };

    render(<AlignmentPowerGraph power={emptyPower} />);

    expect(screen.getByText("0 pts")).toBeInTheDocument();
  });
});
