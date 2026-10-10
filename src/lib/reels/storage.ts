import { createReadStream } from "node:fs";
import { copyFile, mkdir, rm, stat } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

/**
 * Where finished videos go (Phase 12, ADR-031). Never PostgreSQL: the database keeps
 * only the location, size and duration.
 *
 * - `blob`: Vercel Blob (production). Public objects under an unguessable random path,
 *   because Instagram fetches the video by URL (Phase 13). The videos show only a
 *   character that is already public, with no visitor data.
 * - `local`: a directory on the worker's disk (development, or a single host running
 *   both the site and the worker). Served to admins only, by `/api/admin/reels/:id/video`.
 */

export type StoredVideo = { storageKey: string; url: string | null; sizeBytes: number };

export interface VideoStore {
  readonly kind: "blob" | "local";
  put(key: string, filePath: string): Promise<StoredVideo>;
  delete(storageKey: string): Promise<void>;
}

const SAFE_KEY = /^[a-z0-9][a-z0-9/_-]{0,180}\.mp4$/;

export class LocalVideoStore implements VideoStore {
  readonly kind = "local";
  readonly root: string;
  constructor(root: string) {
    this.root = resolve(root);
  }

  /** Absolute path for a key, refusing anything that escapes the root. */
  pathFor(storageKey: string): string {
    if (!SAFE_KEY.test(storageKey) || storageKey.includes("..")) throw new Error("Invalid key");
    const full = resolve(join(this.root, storageKey));
    if (!full.startsWith(this.root + sep)) throw new Error("Invalid key");
    return full;
  }

  async put(key: string, filePath: string): Promise<StoredVideo> {
    const target = this.pathFor(key);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(filePath, target);
    return { storageKey: key, url: null, sizeBytes: (await stat(target)).size };
  }

  async delete(storageKey: string) {
    await rm(this.pathFor(storageKey), { force: true });
  }
}

export class BlobVideoStore implements VideoStore {
  readonly kind = "blob";
  constructor(private readonly token: string) {}

  async put(key: string, filePath: string): Promise<StoredVideo> {
    if (!SAFE_KEY.test(key)) throw new Error("Invalid key");
    const { put } = await import("@vercel/blob");
    const { size } = await stat(filePath);
    const blob = await put(key, createReadStream(filePath), {
      access: "public",
      addRandomSuffix: true,
      contentType: "video/mp4",
      multipart: size > 50 * 1024 * 1024,
      token: this.token,
    });
    return { storageKey: blob.url, url: blob.url, sizeBytes: size };
  }

  async delete(storageKey: string) {
    const { del } = await import("@vercel/blob");
    await del(storageKey, { token: this.token });
  }
}

export type ReelStorageConfig = { kind: "blob"; token: string } | { kind: "local"; dir: string };

/** `REEL_STORAGE=blob` needs `BLOB_READ_WRITE_TOKEN`; otherwise videos stay on local disk. */
export function reelStorageConfig(
  env: Record<string, string | undefined> = process.env
): ReelStorageConfig {
  if (env.REEL_STORAGE === "blob") {
    const token = env.BLOB_READ_WRITE_TOKEN?.trim();
    if (!token) throw new Error("REEL_STORAGE=blob needs BLOB_READ_WRITE_TOKEN");
    return { kind: "blob", token };
  }
  return { kind: "local", dir: env.REEL_LOCAL_DIR?.trim() || ".reels" };
}

export function createVideoStore(config: ReelStorageConfig = reelStorageConfig()): VideoStore {
  return config.kind === "blob"
    ? new BlobVideoStore(config.token)
    : new LocalVideoStore(config.dir);
}
