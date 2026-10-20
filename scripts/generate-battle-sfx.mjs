// Generates Battle Arena sound effects as 16-bit mono WAV files in public/sfx/.
// Synthesised entirely from sine/sawtooth waves and seeded noise: 100% original to this
// project, no samples, no third-party audio, no licensing dependencies.
// Deterministic: produces identical bit-for-bit output on every run.
//
// Usage: node scripts/generate-battle-sfx.mjs

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RATE = 44_100;
const OUT = join(process.cwd(), "public", "sfx");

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

// 1. Attack Impact: punchy physical thud + metal ring + transient crack
const impactNoise = noise(42);
const impact = render(0.35, (t) => {
  const sub = Math.exp(-t * 18) * Math.sin(TAU * (130 - 85 * Math.min(1, t * 15)) * t);
  const metal = Math.exp(-t * 24) * 0.4 * (Math.sin(TAU * 420 * t) + 0.3 * Math.sin(TAU * 880 * t));
  const crack = Math.exp(-t * 90) * 0.5 * impactNoise();
  return sub + metal + crack;
});

// 2. Block / Shield Clang: sharp metallic deflection ping + high harmonic shimmer
const blockNoise = noise(19);
const block = render(0.28, (t) => {
  const ping = Math.exp(-t * 16) * (Math.sin(TAU * 680 * t) + 0.5 * Math.sin(TAU * 1360 * t));
  const ring = Math.exp(-t * 10) * 0.25 * Math.sin(TAU * 2040 * t);
  const click = Math.exp(-t * 120) * 0.4 * blockNoise();
  return ping + ring + click;
});

// 3. Victory Climax: resonant orchestral chime / bell chord
const victory = render(1.2, (t) => {
  const root = Math.exp(-t * 3.5) * Math.sin(TAU * 220 * t);
  const third = Math.exp(-t * 3.8) * 0.7 * Math.sin(TAU * 277.18 * t);
  const fifth = Math.exp(-t * 4.0) * 0.8 * Math.sin(TAU * 329.63 * t);
  const octave = Math.exp(-t * 4.5) * 0.6 * Math.sin(TAU * 440 * t);
  const chime = Math.exp(-t * 6.0) * 0.25 * Math.sin(TAU * 880 * t);
  return root + third + fifth + octave + chime;
});

mkdirSync(OUT, { recursive: true });
for (const [name, samples] of Object.entries({
  "battle-impact": impact,
  "battle-block": block,
  "battle-victory": victory,
})) {
  writeFileSync(join(OUT, `${name}.wav`), wav(samples));
  console.log(`Generated ${name}.wav (${(samples.length / RATE).toFixed(2)}s)`);
}
