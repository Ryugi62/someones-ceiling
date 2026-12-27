// Makes Assets/Sounds/thud.wav: a soft, low knock as heard through a floor. Run: node tools/make-thud.mjs
import { lowPass, noise, RATE, save } from "./wav.mjs";

const LENGTH = 0.4;
const samples = new Float64Array(Math.round(RATE * LENGTH));
const hiss = noise(7);
const k = lowPass(160); // two gentle low-pass steps for the noise
let phase = 0;
let knock = 0; // the floor's own ring, high enough for laptop speakers
let low1 = 0;
let low2 = 0;
for (let i = 0; i < samples.length; i++) {
  const t = i / RATE;
  phase += (2 * Math.PI * (52 + 46 * Math.exp(-t * 28))) / RATE; // 98 Hz falling to 52 Hz
  knock += (2 * Math.PI * (330 + 60 * Math.exp(-t * 60))) / RATE;
  low1 += k * (hiss() - low1);
  low2 += k * (low1 - low2);
  const attack = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, t / 0.006));
  const release = Math.min(1, (LENGTH - t) / 0.06);
  samples[i] = attack * release * (Math.sin(phase) * Math.exp(-t * 11) + low2 * 2.2 * Math.exp(-t * 30) + 0.45 * Math.sin(knock) * Math.exp(-t * 34) + 0.3 * Math.sin(knock * 0.57) * Math.exp(-t * 22));
}
save("thud.wav", samples, 0.7);
