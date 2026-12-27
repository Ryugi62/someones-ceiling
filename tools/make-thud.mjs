// Makes Assets/Sounds/thud.wav: a soft, low knock as heard through a floor. Run: node tools/make-thud.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const RATE = 44100;
const LENGTH = 0.4;
const n = Math.round(RATE * LENGTH);
const samples = new Float64Array(n);
let phase = 0;
let seed = 7;
let low1 = 0;
let low2 = 0;
const k = 1 - Math.exp((-2 * Math.PI * 160) / RATE); // two gentle low-pass steps at 160 Hz for the noise
for (let i = 0; i < n; i++) {
  const t = i / RATE;
  phase += (2 * Math.PI * (52 + 46 * Math.exp(-t * 28))) / RATE; // 98 Hz falling to 52 Hz
  seed = (seed * 16807) % 2147483647;
  low1 += k * ((seed / 2147483647) * 2 - 1 - low1);
  low2 += k * (low1 - low2);
  const attack = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, t / 0.006));
  const release = Math.min(1, (LENGTH - t) / 0.06);
  samples[i] = attack * release * (Math.sin(phase) * Math.exp(-t * 11) + low2 * 2.2 * Math.exp(-t * 30));
}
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
samples.forEach((s, i) => wav.writeInt16LE(Math.round((s / peak) * 0.7 * 32767), 44 + i * 2));
const out = new URL("../Assets/Sounds/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("thud.wav", out), wav);
console.log(`thud.wav ${LENGTH}s, ${wav.length} bytes`);
