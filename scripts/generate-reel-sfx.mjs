// Generates the reel's sound effects (Phase 12) as 16-bit mono WAV files in
// remotion/public/sfx/. Synthesised from sine waves and seeded noise: original to this
// project, no samples, nothing to license. Deterministic: same output on every run.
//
//   node scripts/generate-reel-sfx.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RATE = 44_100;
const OUT = join(import.meta.dirname, "..", "remotion", "public", "sfx");

function noise(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 31 - 1;
  };
}

function render(seconds, sample) {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = sample(i / RATE, i);
  // Normalise to -1 dBFS.
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  const gain = 0.89 / peak;
  return out.map((v) => v * gain);
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) =>
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2)
  );
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const TAU = Math.PI * 2;

// A short wooden tick: a bright click plus a quickly decaying 2.2 kHz tone.
const tickNoise = noise(7);
const tick = render(0.045, (t) => {
  const env = Math.exp(-t * 160);
  return env * (0.6 * Math.sin(TAU * 2200 * t) + 0.4 * tickNoise());
});

// A stop click: a falling pluck from 660 Hz with a soft body.
const land = render(0.22, (t) => {
  const f = 660 - 300 * Math.min(1, t * 12);
  const env = Math.exp(-t * 22);
  return env * (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t));
});

// A cinematic impact: a sub boom dropping from 90 to 45 Hz, a noise burst and a shimmer.
const impactNoise = noise(11);
let lowpass = 0;
const impact = render(1.4, (t) => {
  const boom = Math.exp(-t * 3.2) * Math.sin(TAU * (45 * t + (45 / 6) * (1 - Math.exp(-t * 6))));
  lowpass += 0.08 * (impactNoise() - lowpass);
  const burst = Math.exp(-t * 9) * lowpass * 2.5;
  const shimmer = Math.exp(-t * 2.5) * 0.12 * Math.sin(TAU * 1320 * t) * Math.sin(TAU * 5 * t);
  return boom + burst + shimmer;
});

mkdirSync(OUT, { recursive: true });
for (const [name, samples] of Object.entries({ tick, land, impact })) {
  writeFileSync(join(OUT, `${name}.wav`), wav(samples));
  console.log(`${name}.wav  ${(samples.length / RATE).toFixed(2)} s`);
}
