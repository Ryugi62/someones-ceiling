import test from 'node:test'; import assert from 'node:assert/strict';
import { SleepModel, footStrength, toyStrength, MAT_START, STEP_LENGTH } from '../Assets/Scripts/SleepModel.ts';
import { Walk } from '../Assets/Scripts/Walk.ts';
const DT = 1 / 60, OUT = [[0,0],[0,-190],[80,-370]], HOME = [[80,-370],[0,-190],[0,12]];
const dropToy = mat => { const m = new SleepModel(); m.mat = mat; m.hit(0, -215, toyStrength(45), 1, 'toy'); return m; };
// Frame by frame along a path, through Walk and SleepModel, the way the Lens does it.
const walk = (path, speed) => { const m = new SleepModel(), w = new Walk(STEP_LENGTH); m.mat = MAT_START; let wokeAt = 0, steps = 0, t = 0;
  const frame = (x, z) => { t += DT; m.decay(DT); const s = w.move(x, z, DT); if (!s) return; steps++; m.hit(x, z, footStrength(s.speed), t, 'foot'); if (m.awakeAt !== null && !wokeAt) wokeAt = steps; };
  frame(...path[0]);
  for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / speed / DT); for (let k = 1; k <= n; k++) frame(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); }
  return { m, wokeAt, steps }; };
test('bare floor toy wakes her, 0.55 s later', () => { const m = dropToy(null); assert.equal(m.sum.toFixed(2), '0.74'); assert.equal(m.awakeAt, 1.55); });
test('same toy on the mat does not', () => { const m = dropToy(MAT_START); assert.equal(m.sum.toFixed(2), '0.13'); assert.equal(m.awakeAt, null); });
test('normal walk over the mat to the far side wakes her on exactly step five', () => assert.equal(walk(OUT, 113).wokeAt, 5));
test('the same way back slowly is six steps and does not', () => { const { wokeAt, steps } = walk(HOME, 55); assert.equal(wokeAt, 0); assert.equal(steps, 6); });
test('a mat moved far away is a bare floor', () => assert.equal(dropToy({ x: 400, z: -215 }).awakeAt, 1.55));
test('three seconds awake, then asleep again from zero', () => { const m = dropToy(null); assert.equal(m.settle(4.5), false); assert.equal(m.settle(4.6), true); assert.equal(m.awakeAt, null); assert.equal(m.sum, 0); });
test('kept awake: the three seconds count from the last time that was asked, and never before she sits up', () => { const m = dropToy(null); m.stayAwake(1.2); assert.equal(m.awakeAt, 1.55); m.stayAwake(9); assert.equal(m.settle(11.9), false); assert.equal(m.settle(12.1), true); m.stayAwake(13); assert.equal(m.awakeAt, null); });
