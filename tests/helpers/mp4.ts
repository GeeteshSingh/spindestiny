/**
 * Synthetic MP4 files for tests (no encoder): just the box structure the validator reads.
 * Not playable video; never used outside tests.
 */

function box(type: string, ...children: Buffer[]): Buffer {
  const body = Buffer.concat(children);
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + body.length, 0);
  header.write(type, 4, "latin1");
  return Buffer.concat([header, body]);
}
const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0, 0);
  return b;
};

function mvhd(durationMs: number) {
  const b = Buffer.alloc(100);
  b.writeUInt32BE(1000, 12); // timescale (ms)
  b.writeUInt32BE(durationMs, 16);
  return box("mvhd", b);
}
function tkhd(width: number, height: number) {
  const b = Buffer.alloc(84);
  b.writeUInt32BE(width << 16, 76);
  b.writeUInt32BE(height << 16, 80);
  return box("tkhd", b);
}
function track(handler: string, codec: string, size?: { width: number; height: number }) {
  const hdlr = box("hdlr", Buffer.alloc(8), Buffer.from(handler, "latin1"), Buffer.alloc(12));
  const stsd = box("stsd", Buffer.alloc(4), u32(1), box(codec, Buffer.alloc(16)));
  return box(
    "trak",
    ...(size ? [tkhd(size.width, size.height)] : [tkhd(0, 0)]),
    box("mdia", hdlr, box("minf", box("stbl", stsd)))
  );
}

export type Mp4Options = {
  durationMs?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  audioCodec?: string | null;
  fastStart?: boolean;
  mdatBytes?: number;
};

export function syntheticMp4(o: Mp4Options = {}): Buffer {
  const moov = box(
    "moov",
    mvhd(o.durationMs ?? 41_800),
    track("vide", o.videoCodec ?? "avc1", { width: o.width ?? 1080, height: o.height ?? 1920 }),
    ...(o.audioCodec === null ? [] : [track("soun", o.audioCodec ?? "mp4a")])
  );
  const ftyp = box(
    "ftyp",
    Buffer.from("isom", "latin1"),
    u32(512),
    Buffer.from("isomiso2avc1mp41", "latin1")
  );
  const mdat = box("mdat", Buffer.alloc(o.mdatBytes ?? 2048, 7));
  return o.fastStart === false
    ? Buffer.concat([ftyp, mdat, moov])
    : Buffer.concat([ftyp, moov, mdat]);
}
