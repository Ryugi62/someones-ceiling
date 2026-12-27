// Writes a 16-bit mono WAV into Assets/Sounds/, scaled so its loudest sample is `level`.
import { mkdirSync, writeFileSync } from "node:fs";

export const RATE = 44100;

/** Repeatable noise from -1 to 1. */
export const noise = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** How far a one-pole low-pass moves per sample. */
export const lowPass = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / RATE);

export function save(name, samples, level) {
  const n = samples.length;
  const peak = samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
  const wav = Buffer.alloc(44 + n * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + n * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(n * 2, 40);
  samples.forEach((s, i) => wav.writeInt16LE(Math.round((s / peak) * level * 32767), 44 + i * 2));
  const out = new URL("../Assets/Sounds/", import.meta.url);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL(name, out), wav);
  console.log(`${name} ${(n / RATE).toFixed(2)}s, ${wav.length} bytes`);
}
