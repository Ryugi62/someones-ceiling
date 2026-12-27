// Makes Assets/Sounds/rustle.wav: a blanket pushed aside, two short brushes. Run: node tools/make-rustle.mjs
import { lowPass, noise, RATE, save } from "./wav.mjs";

const LENGTH = 0.75;
const samples = new Float64Array(Math.round(RATE * LENGTH));
const hiss = noise(41);
const wobble = noise(97);
const top = lowPass(2600);
const bottom = lowPass(350);
const slow = lowPass(18);
let high = 0;
let high2 = 0;
let low = 0;
let grain = 0;
const brush = (t, start, length) => (t < start || t > start + length ? 0 : Math.sin((Math.PI * (t - start)) / length) ** 2);
for (let i = 0; i < samples.length; i++) {
  const t = i / RATE;
  high += top * (hiss() - high);
  high2 += top * (high - high2);
  low += bottom * (high2 - low);
  grain += slow * (wobble() - grain); // cloth catches and slips
  samples[i] = (high2 - low) * (brush(t, 0, 0.34) + 0.6 * brush(t, 0.28, 0.46)) * (0.7 + Math.min(1, Math.abs(grain) * 25));
}
save("rustle.wav", samples, 0.35);
