// Makes Assets/Sounds/step.wav: a bare heel on a floor, softer and rounder than the toy. Run: node tools/make-step.mjs
import { lowPass, noise, RATE, save } from "./wav.mjs";

const LENGTH = 0.32;
const samples = new Float64Array(Math.round(RATE * LENGTH));
const hiss = noise(23);
const k = lowPass(110);
let phase = 0;
let knock = 0; // the floor's own ring, high enough for laptop speakers
let low1 = 0;
let low2 = 0;
for (let i = 0; i < samples.length; i++) {
  const t = i / RATE;
  phase += (2 * Math.PI * (44 + 24 * Math.exp(-t * 20))) / RATE; // 68 Hz falling to 44 Hz
  knock += (2 * Math.PI * (235 + 40 * Math.exp(-t * 40))) / RATE;
  low1 += k * (hiss() - low1);
  low2 += k * (low1 - low2);
  const attack = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, t / 0.016)); // slow start: no click
  const release = Math.min(1, (LENGTH - t) / 0.08);
  samples[i] = attack * release * (Math.sin(phase) * Math.exp(-t * 15) + low2 * 1.6 * Math.exp(-t * 20) + 0.4 * Math.sin(knock) * Math.exp(-t * 26) + 0.25 * Math.sin(knock * 0.6) * Math.exp(-t * 18));
}
save("step.wav", samples, 0.5);
