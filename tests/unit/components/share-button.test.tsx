import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShareButton } from "@/components/spin/share-button";

const url = "http://localhost:3000/characters/0a1b2c3d4e5f";
const original = { share: navigator.share, clipboard: navigator.clipboard };

function setNavigator(share?: unknown, clipboard?: unknown) {
  Object.defineProperty(navigator, "share", { value: share, configurable: true });
  Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
}

afterEach(() => setNavigator(original.share, original.clipboard));

async function clickShare() {
  render(<ShareButton url={url} title="Name | SpinDestiny" text="Meet Name" />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Share character" }));
  });
}

describe("ShareButton", () => {
  it("uses the native share sheet with the canonical URL only", async () => {
    const share = vi.fn(async () => {});
    setNavigator(share, undefined);
    await clickShare();
    expect(share).toHaveBeenCalledWith({ url, title: "Name | SpinDestiny", text: "Meet Name" });
    expect(screen.getByRole("status")).toHaveTextContent("Shared.");
  });

  it("says nothing when the share sheet is dismissed", async () => {
    setNavigator(
      vi.fn(async () => {
        throw new DOMException("dismissed", "AbortError");
      }),
      { writeText: vi.fn() }
    );
    await clickShare();
    expect(screen.getByRole("status")).toHaveTextContent("");
    expect(screen.queryByLabelText("Character link")).toBeNull();
  });

  it("copies the link when native sharing is unavailable", async () => {
    const writeText = vi.fn(async () => {});
    setNavigator(undefined, { writeText });
    await clickShare();
    expect(writeText).toHaveBeenCalledWith(url);
    expect(screen.getByRole("status")).toHaveTextContent("Link copied to your clipboard.");
  });

  it("shows the link for manual copying when copying fails", async () => {
    setNavigator(undefined, {
      writeText: vi.fn(async () => {
        throw new Error("denied");
      }),
    });
    await clickShare();
    expect(screen.getByRole("status")).toHaveTextContent(/Copy the link below/);
    expect(screen.getByLabelText("Character link")).toHaveValue(url);
  });

  it("shows the link for manual copying when no API exists", async () => {
    setNavigator(undefined, undefined);
    await clickShare();
    expect(screen.getByLabelText("Character link")).toHaveValue(url);
  });
});
