// @vitest-environment jsdom
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CharacterPortrait } from "@/components/character/character-portrait";

describe("CharacterPortrait", () => {
  it("renders custom portrait when valid portraitUrl is provided", () => {
    render(
      <CharacterPortrait
        name="Sir Roderick"
        alignment="hero"
        portraitUrl="https://example.com/portraits/roderick.png"
      />
    );

    const img = screen.getByRole("img", { name: "Sir Roderick" });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "https://example.com/portraits/roderick.png");
    expect(screen.getByTestId("character-portrait")).toBeInTheDocument();
  });

  it("falls back to thematic CharacterCrest when portraitUrl is absent", () => {
    render(<CharacterPortrait name="Sir Roderick" alignment="hero" />);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByTestId("character-portrait-fallback")).toBeInTheDocument();
  });

  it("falls back to thematic CharacterCrest when portraitUrl fails to load (onError)", () => {
    render(
      <CharacterPortrait
        name="Sir Roderick"
        alignment="hero"
        portraitUrl="https://example.com/broken.png"
      />
    );

    const img = screen.getByRole("img", { name: "Sir Roderick" });
    fireEvent.error(img);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByTestId("character-portrait-fallback")).toBeInTheDocument();
  });

  it("supports antihero alignment for the fallback crest", () => {
    render(<CharacterPortrait name="The Renewer" alignment="antihero" />);

    const fallback = screen.getByTestId("character-portrait-fallback");
    expect(fallback).toBeInTheDocument();
    // svg element within fallback
    const svg = fallback.querySelector("svg");
    expect(svg).toBeInTheDocument();
  });
});
