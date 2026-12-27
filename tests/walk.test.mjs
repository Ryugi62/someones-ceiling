import test from 'node:test'; import assert from 'node:assert/strict';
import { Walk } from '../Assets/Scripts/Walk.ts';
const DT = 1 / 60, walker = () => new Walk(62);
const go = (w, from, speed, seconds) => { const steps = []; let x = from; for (let t = 0; t < seconds; t += DT) { x += speed * DT; const s = w.move(x, 0, DT); if (s) steps.push(s); } return { steps, x }; };

test('one step every 62 cm, at the real speed', () => { for (const v of [55, 113]) { const { steps } = go(walker(), 0, v, 6.3 * 62 / v); assert.equal(steps.length, 6); for (const s of steps) assert.ok(Math.abs(s.speed - v) < v * .06, `${s.speed} for ${v}`); } });
test('standing still first does not make the first step look slow', () => { const w = walker(); go(w, 0, 0, 5); const { steps } = go(w, 0, 113, .7); assert.ok(Math.abs(steps[0].speed - 113) < 8, String(steps[0].speed)); });
test('a pause in the middle of a step is not walking time', () => { const w = walker(); const { x } = go(w, 0, 113, .3); go(w, x, 0, 4); const { steps } = go(w, x, 113, .4); assert.ok(Math.abs(steps[0].speed - 113) < 12, String(steps[0].speed)); });
test('a jump of more than 100 cm in one frame is not a step', () => { const w = walker(); w.move(0, 0, DT); assert.equal(w.move(300, 0, DT), null); assert.equal(w.move(350, 0, DT), null); });
test('swaying in place never adds up to a step', () => { const w = walker(); for (let i = 0; i < 6000; i++) assert.equal(w.move(4 * Math.sin(i / 20), 0, DT), null); });
