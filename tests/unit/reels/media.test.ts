// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inspectMp4, inspectMp4File } from "@/lib/reels/media";
import { PLATFORM_LIMITS } from "@/lib/reels/service";
import { syntheticMp4 } from "../../helpers/mp4";

const expectSpec = { width: 1080, height: 1920, ...PLATFORM_LIMITS };

describe("rendered video validation (Phase 15)", () => {
  it("accepts a fast-start MP4 with H.264 1080×1920 video and AAC audio", () => {
    const r = inspectMp4(syntheticMp4(), expectSpec);
    expect(r).toMatchObject({
      ok: true,
      problems: [],
      durationMs: 41_800,
      width: 1080,
      height: 1920,
      videoCodec: "avc1",
      audioCodec: "mp4a",
      fastStart: true,
    });
    expect(inspectMp4(syntheticMp4({ videoCodec: "hvc1" }), expectSpec).ok).toBe(true);
  });

  it.each([
    [
      "not an MP4",
      Buffer.from("<html>not a video</html>, padded out to be long enough"),
      /not an MP4/,
    ],
    ["empty", Buffer.alloc(0), /too small/],
    ["moov after the media data", syntheticMp4({ fastStart: false }), /not fast start/],
    ["VP9 video", syntheticMp4({ videoCodec: "vp09" }), /unsupported video codec vp09/],
    ["no audio", syntheticMp4({ audioCodec: null }), /no audio track/],
    ["Opus audio", syntheticMp4({ audioCodec: "Opus" }), /unsupported audio codec/],
    [
      "landscape",
      syntheticMp4({ width: 1920, height: 1080 }),
      /size 1920×1080, expected 1080×1920/,
    ],
    ["too short", syntheticMp4({ durationMs: 2000 }), /duration 2000 ms/],
    ["too long", syntheticMp4({ durationMs: 16 * 60_000 }), /outside the platform limits/],
    ["truncated", syntheticMp4().subarray(0, 120), /corrupt|no media data|no moov/],
  ])("rejects %s", (_name, buf, problem) => {
    const r = inspectMp4(buf as Buffer, expectSpec);
    expect(r.ok).toBe(false);
    expect(r.problems.join("; ")).toMatch(problem);
  });

  it("refuses files over the size limit without reading them", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sd-media-"));
    try {
      const file = join(dir, "v.mp4");
      await writeFile(file, syntheticMp4());
      expect((await inspectMp4File(file, expectSpec)).ok).toBe(true);
      const r = await inspectMp4File(file, { ...expectSpec, maxBytes: 100 });
      expect(r.ok).toBe(false);
      expect(r.problems[0]).toMatch(/over the 100-byte limit/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
