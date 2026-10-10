import { open } from "node:fs/promises";

/**
 * Rendered-video validation (Phase 15). Reads the MP4 box structure, with no FFmpeg and
 * no dependency, and checks what Instagram requires for Reels before a file can be
 * stored or published:
 * - an MP4 container (`ftyp`) with the `moov` index before the media data (fast start);
 * - an H.264 or HEVC video track at the template's size;
 * - an AAC audio track;
 * - a duration within the platform limits.
 *
 * A file that fails is rejected; the render is recorded as failed, never as publishable.
 */

export type MediaReport = {
  ok: boolean;
  problems: string[];
  durationMs: number | null;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  fastStart: boolean;
};

type Box = { type: string; start: number; headerSize: number; size: number };

/** Boxes directly inside [start, end). */
function boxes(buf: Buffer, start: number, end: number): Box[] {
  const out: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    let headerSize = 8;
    if (size === 1) {
      if (at + 16 > end) break;
      size = Number(buf.readBigUInt64BE(at + 8));
      headerSize = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < headerSize || at + size > end) {
      out.push({ type: "!bad", start: at, headerSize, size: 0 });
      break;
    }
    out.push({ type, start: at, headerSize, size });
    at += size;
  }
  return out;
}

const child = (buf: Buffer, parent: Box, type: string) =>
  boxes(buf, parent.start + parent.headerSize, parent.start + parent.size).find(
    (b) => b.type === type
  );

const path = (buf: Buffer, parent: Box, ...types: string[]) => {
  let box: Box | undefined = parent;
  for (const t of types) {
    if (!box) return undefined;
    box = child(buf, box, t);
  }
  return box;
};

/** Validates an MP4 held in memory (the worker reads the rendered file; tests pass bytes). */
export function inspectMp4(
  buf: Buffer,
  expect: { width: number; height: number; minDurationMs: number; maxDurationMs: number }
): MediaReport {
  const problems: string[] = [];
  const report: MediaReport = {
    ok: false,
    problems,
    durationMs: null,
    width: null,
    height: null,
    videoCodec: null,
    audioCodec: null,
    fastStart: false,
  };
  if (buf.length < 16) {
    problems.push("file too small");
    return report;
  }
  const top = boxes(buf, 0, buf.length);
  if (top[0]?.type !== "ftyp") problems.push("not an MP4 (no ftyp box first)");
  if (top.some((b) => b.type === "!bad")) problems.push("corrupt box structure");
  const moovIndex = top.findIndex((b) => b.type === "moov");
  const mdatIndex = top.findIndex((b) => b.type === "mdat");
  if (moovIndex < 0) problems.push("no moov box");
  if (mdatIndex < 0) problems.push("no media data");
  report.fastStart = moovIndex >= 0 && mdatIndex >= 0 && moovIndex < mdatIndex;
  if (moovIndex >= 0 && mdatIndex >= 0 && !report.fastStart)
    problems.push("moov is not before the media data (not fast start)");

  const moov = top[moovIndex];
  if (moov) {
    const mvhd = child(buf, moov, "mvhd");
    if (mvhd) {
      const c = mvhd.start + mvhd.headerSize;
      const version = buf.readUInt8(c);
      const timescale = buf.readUInt32BE(c + (version === 1 ? 20 : 12));
      const duration =
        version === 1 ? Number(buf.readBigUInt64BE(c + 24)) : buf.readUInt32BE(c + 16);
      if (timescale > 0) report.durationMs = Math.round((duration / timescale) * 1000);
    }
    for (const trak of boxes(buf, moov.start + moov.headerSize, moov.start + moov.size)) {
      if (trak.type !== "trak") continue;
      const hdlr = path(buf, trak, "mdia", "hdlr");
      const handler = hdlr
        ? buf.toString(
            "latin1",
            hdlr.start + hdlr.headerSize + 8,
            hdlr.start + hdlr.headerSize + 12
          )
        : "";
      const stsd = path(buf, trak, "mdia", "minf", "stbl", "stsd");
      // stsd: version/flags (4) + entry count (4), then the first sample entry box.
      const entry = stsd
        ? buf.toString(
            "latin1",
            stsd.start + stsd.headerSize + 12,
            stsd.start + stsd.headerSize + 16
          )
        : "";
      if (handler === "vide") {
        report.videoCodec = entry;
        const tkhd = child(buf, trak, "tkhd");
        if (tkhd) {
          const c = tkhd.start + tkhd.headerSize;
          const offset = buf.readUInt8(c) === 1 ? 88 : 76;
          report.width = buf.readUInt32BE(c + offset) >>> 16;
          report.height = buf.readUInt32BE(c + offset + 4) >>> 16;
        }
      } else if (handler === "soun") {
        report.audioCodec = entry;
      }
    }
  }

  if (!report.videoCodec) problems.push("no video track");
  else if (!["avc1", "avc3", "hvc1", "hev1"].includes(report.videoCodec))
    problems.push(`unsupported video codec ${report.videoCodec}`);
  if (!report.audioCodec) problems.push("no audio track");
  else if (report.audioCodec !== "mp4a")
    problems.push(`unsupported audio codec ${report.audioCodec}`);
  if (report.videoCodec && (report.width !== expect.width || report.height !== expect.height))
    problems.push(
      `size ${report.width}×${report.height}, expected ${expect.width}×${expect.height}`
    );
  if (report.durationMs === null) problems.push("unknown duration");
  else if (report.durationMs < expect.minDurationMs || report.durationMs > expect.maxDurationMs)
    problems.push(`duration ${report.durationMs} ms outside the platform limits`);

  report.ok = problems.length === 0;
  return report;
}

/** Reads at most `maxBytes` (the platform limit) and inspects the file. */
export async function inspectMp4File(
  filePath: string,
  expect: Parameters<typeof inspectMp4>[1] & { maxBytes: number }
): Promise<MediaReport & { sizeBytes: number }> {
  const handle = await open(filePath);
  try {
    const { size } = await handle.stat();
    if (size > expect.maxBytes) {
      return {
        ok: false,
        problems: [`file is ${size} bytes, over the ${expect.maxBytes}-byte limit`],
        durationMs: null,
        width: null,
        height: null,
        videoCodec: null,
        audioCodec: null,
        fastStart: false,
        sizeBytes: size,
      };
    }
    const buf = Buffer.alloc(size);
    await handle.read(buf, 0, size, 0);
    return { ...inspectMp4(buf, expect), sizeBytes: size };
  } finally {
    await handle.close();
  }
}
