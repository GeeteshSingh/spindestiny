// @vitest-environment node
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { LocalVideoStore, createVideoStore, reelStorageConfig } from "@/lib/reels/storage";

const dirs: string[] = [];
afterAll(async () => {
  for (const d of dirs) await rm(d, { recursive: true, force: true });
});
async function tempDir() {
  const d = await mkdtemp(join(tmpdir(), "sd-store-"));
  dirs.push(d);
  return d;
}

describe("video storage (Phase 12)", () => {
  it("local store copies, measures and deletes files", async () => {
    const root = await tempDir();
    const src = join(await tempDir(), "in.mp4");
    await writeFile(src, Buffer.alloc(1234, 7));
    const store = new LocalVideoStore(root);
    const stored = await store.put("reels/abc-t1-12345678.mp4", src);
    expect(stored).toEqual({ storageKey: "reels/abc-t1-12345678.mp4", url: null, sizeBytes: 1234 });
    expect((await readFile(store.pathFor(stored.storageKey))).length).toBe(1234);
    await store.delete(stored.storageKey);
    await expect(stat(store.pathFor(stored.storageKey))).rejects.toThrow();
    await store.delete(stored.storageKey); // idempotent
  });

  it("refuses keys that could escape the store directory", async () => {
    const store = new LocalVideoStore(await tempDir());
    for (const key of ["../x.mp4", "/etc/passwd", "reels/../../x.mp4", "a.txt", "", "REELS/x.mp4"])
      expect(() => store.pathFor(key), key).toThrow();
  });

  it("chooses Blob only when configured with a token", () => {
    expect(reelStorageConfig({})).toEqual({ kind: "local", dir: ".reels" });
    expect(reelStorageConfig({ REEL_LOCAL_DIR: "/data/reels" })).toEqual({
      kind: "local",
      dir: "/data/reels",
    });
    expect(() => reelStorageConfig({ REEL_STORAGE: "blob" })).toThrow(/BLOB_READ_WRITE_TOKEN/);
    expect(reelStorageConfig({ REEL_STORAGE: "blob", BLOB_READ_WRITE_TOKEN: "t" }).kind).toBe(
      "blob"
    );
    expect(createVideoStore({ kind: "blob", token: "t" }).kind).toBe("blob");
  });
});
