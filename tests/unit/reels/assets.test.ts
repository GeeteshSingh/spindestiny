// @vitest-environment node
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ASSET_MANIFEST } from "@/config/asset-manifest";
import { checkAssets } from "@/lib/reels/assets";

const ROOT = process.cwd();
const temps: string[] = [];
afterAll(async () => {
  for (const t of temps) await rm(t, { recursive: true, force: true });
});
/** A copy of the reel assets and composition sources to tamper with. */
async function copy() {
  const dir = await mkdtemp(join(tmpdir(), "sd-assets-"));
  temps.push(dir);
  await cp(join(ROOT, "remotion"), join(dir, "remotion"), { recursive: true });
  return dir;
}

describe("production asset checklist (Phase 15)", () => {
  it("the repository's reel assets are all listed, licensed, approved and unchanged", async () => {
    const result = await checkAssets(ROOT);
    expect(result.problems).toEqual([]);
    expect(result.checked).toBe(5); // 3 sounds + 2 fonts
    for (const e of ASSET_MANIFEST) {
      expect(e.licence.length, e.id).toBeGreaterThan(0);
      expect(e.approved, e.id).toBe(true);
    }
  });

  it("rejects an unlisted file (e.g. an unlicensed music track)", async () => {
    const dir = await copy();
    await mkdir(join(dir, "remotion/public/music"), { recursive: true });
    await writeFile(join(dir, "remotion/public/music/hit-song.mp3"), "ID3");
    const result = await checkAssets(dir);
    expect(result.ok).toBe(false);
    expect(result.problems).toContain(
      "remotion/public/music/hit-song.mp3: not in the asset checklist"
    );
  });

  it("rejects an approved file that was replaced", async () => {
    const dir = await copy();
    await writeFile(join(dir, "remotion/public/sfx/tick.wav"), "swapped for something else");
    expect((await checkAssets(dir)).problems).toContain(
      "remotion/public/sfx/tick.wav: changed since it was approved"
    );
  });

  it("rejects an unapproved asset and an unlisted font", async () => {
    const dir = await copy();
    const manifest = ASSET_MANIFEST.map((e) =>
      e.id.endsWith("land.wav") ? { ...e, approved: false } : e
    );
    await writeFile(
      join(dir, "remotion/extra.tsx"),
      'import { loadFont } from "@remotion/google-fonts/Roboto";\n'
    );
    const result = await checkAssets(dir, manifest);
    expect(result.problems).toEqual(
      expect.arrayContaining([
        "remotion/public/sfx/land.wav: not approved",
        "font Roboto: not in the asset checklist",
      ])
    );
  });

  it("reports a listed file that has gone missing", async () => {
    const dir = await copy();
    await rm(join(dir, "remotion/public/sfx/impact.wav"));
    expect((await checkAssets(dir)).problems).toContain(
      "remotion/public/sfx/impact.wav: listed but missing"
    );
  });
});
