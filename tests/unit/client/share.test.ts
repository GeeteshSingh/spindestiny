// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { canonicalCharacterUrl, shareLink } from "@/lib/client/share";

const data = { url: "https://spindestiny.example/characters/0a1b2c3d4e5f", title: "T", text: "X" };

describe("canonicalCharacterUrl", () => {
  it("uses the public /characters/{id} route on the site origin", () => {
    expect(canonicalCharacterUrl("0a1b2c3d4e5f", "http://localhost:3100")).toBe(
      "http://localhost:3100/characters/0a1b2c3d4e5f"
    );
  });

  it("prefers the configured site URL", () => {
    expect(
      canonicalCharacterUrl("0a1b2c3d4e5f", "http://localhost:3100", "https://spindestiny.example")
    ).toBe("https://spindestiny.example/characters/0a1b2c3d4e5f");
  });

  it.each(["", "../admin", "ABCDEFGHIJKL", "0a1b2c3d4e5f?x=1"])(
    "rejects a malformed id %j",
    (id) => {
      expect(() => canonicalCharacterUrl(id, "http://localhost")).toThrow();
    }
  );
});

describe("shareLink", () => {
  it("uses the native share sheet when available", async () => {
    const share = vi.fn(async () => {});
    expect(await shareLink(data, { share })).toBe("shared");
    expect(share).toHaveBeenCalledWith(data);
  });

  it("treats a dismissed share sheet as a cancellation, not an error", async () => {
    const share = vi.fn(async () => {
      throw new DOMException("dismissed", "AbortError");
    });
    const writeText = vi.fn(async () => {});
    expect(await shareLink(data, { share, clipboard: { writeText } })).toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("falls back to the clipboard when sharing fails for another reason", async () => {
    const share = vi.fn(async () => {
      throw new DOMException("not allowed", "NotAllowedError");
    });
    const writeText = vi.fn(async () => {});
    expect(await shareLink(data, { share, clipboard: { writeText } })).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(data.url);
  });

  it("copies the link when native sharing is unsupported", async () => {
    const writeText = vi.fn(async () => {});
    expect(await shareLink(data, { clipboard: { writeText } })).toBe("copied");
  });

  it("asks for a manual copy when the clipboard write fails", async () => {
    const writeText = vi.fn(async () => {
      throw new Error("denied");
    });
    expect(await shareLink(data, { clipboard: { writeText } })).toBe("manual");
  });

  it("asks for a manual copy when neither API exists", async () => {
    expect(await shareLink(data, {})).toBe("manual");
  });

  it("shares only the public URL, title and text", async () => {
    const share = vi.fn(async () => {});
    await shareLink(data, { share });
    expect(Object.keys((share.mock.calls[0] as unknown[])[0] as object).sort()).toEqual([
      "text",
      "title",
      "url",
    ]);
  });
});
