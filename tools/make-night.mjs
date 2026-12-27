// Makes Assets/Sounds/night.wav: the low hush of a home at night, 8 seconds, loops without a seam. Run: node tools/make-night.mjs
import { lowPass, noise, RATE, save } from "./wav.mjs";

const LENGTH = 8;
const FADE = 1; // the last second is mixed into the first, so the end meets the start
const n = RATE * LENGTH;
const f = RATE * FADE;
const hiss = noise(41);
const k = lowPass(320);
const raw = new Float64Array(n + f);
let low1 = 0;
let low2 = 0;
for (let i = 0; i < raw.length; i++) {
  low1 += k * (hiss() - low1);
  low2 += k * (low1 - low2);
  raw[i] = low2;
}
const samples = raw.slice(0, n);
for (let i = 0; i < f; i++) {
  const u = i / f;
  samples[i] = raw[i] * Math.sqrt(u) + raw[n + i] * Math.sqrt(1 - u);
}
save("night.wav", samples, 0.12);
