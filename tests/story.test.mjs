import test from 'node:test'; import assert from 'node:assert/strict';
import { Story } from '../Assets/Scripts/Story.ts';
import { SleepModel, footStrength, toyStrength, MAT_START, MAT_WALK } from '../Assets/Scripts/SleepModel.ts';
const PATH = [[-60,-120],[-35,-175],[5,-215],[30,-265],[60,-320],[100,-370]];
const DT = 1 / 60;

// Story and SleepModel together, the way the Lens runs them.
class Night {
  constructor(step = 'quiet') { this.t = 0; this.m = new SleepModel(); this.s = new Story(); this.texts = []; this.entered = []; this.s.enter(step, 0); }
  run(seconds) { for (let e = this.t + seconds; this.t < e;) { this.t += DT; this.m.decay(DT); this.m.settle(this.t);
    const c = this.s.update(this.t, this.m.awakeAt !== null && this.t >= this.m.awakeAt);
    if (c) { this.entered.push(c); if (!(c === 'free')) this.m.reset(); this.m.mat = { mat: null, matDrop: MAT_START, walk: MAT_WALK, slow: MAT_WALK }[c] ?? this.m.mat; }
    const now = this.s.says ? [this.s.says.main, this.s.says.small].filter(Boolean).join(' | ') : ''; if (now && now !== this.texts.at(-1)) this.texts.push(now); } return this; }
  drop(height = 45, x = 0) { this.m.hit(x, -215, toyStrength(height), this.t, 'toy'); this.s.impact(this.t, this.m.onMat(x, -215)); return this; }
  walk(speed, gap) { for (const [x, z] of PATH) { this.run(gap); const st = this.m.hit(x, z, footStrength(speed), this.t, 'foot'); this.s.footstep(this.t, st < 0.14); } return this; }
}

test('the whole story, one text at a time, in the exact words of the brief', () => {
  const n = new Night().run(4); assert.equal(n.s.step, 'hold');
  n.s.grab(); n.run(.5).drop(); assert.equal(n.s.step, 'bare');
  n.run(4); assert.equal(n.s.step, 'mat');
  n.run(1); n.s.matPlaced(n.t); n.run(.1); assert.equal(n.s.step, 'matDrop');
  n.s.grab(); n.run(.5).drop().run(4); assert.equal(n.s.step, 'walk');
  n.walk(113, .55).run(6); assert.equal(n.s.step, 'slow');
  n.walk(55, 1.13).run(1); assert.equal(n.s.step, 'free');
  assert.deepEqual(n.texts, ['Someone sleeps below.', 'Let go.', 'You woke her.', 'Drag the mat.', 'Still asleep.', 'You woke her.', 'Mats stop toys.\nNot feet.', 'Slower.', 'She slept through it. | 1 mat, 6 slow steps']);
  assert.deepEqual(n.entered, ['hold', 'mat', 'matDrop', 'walk', 'slow', 'free']);
});
test('nothing is said while the toy waits, "Let go." only while it is held', () => { const n = new Night('hold').run(5); assert.equal(n.s.says, null); n.s.grab(); n.run(.1); assert.equal(n.s.says.main, 'Let go.'); });
test('a drop too low to wake her: only the toy step repeats', () => { const n = new Night('hold').run(1).drop(5).run(3.2); assert.equal(n.s.step, 'hold'); assert.deepEqual(n.texts, []); });
test('toy dropped beside the mat wakes her: that step repeats after her 3 seconds', () => {
  const n = new Night('matDrop'); n.m.mat = MAT_START; n.run(.1).drop(45, -70).run(3.4); assert.equal(n.s.says.main, 'You woke her.'); assert.deepEqual(n.entered, []);
  n.run(.3); assert.deepEqual(n.entered, ['matDrop']); assert.equal(n.s.says, null); });
test('toy dropped off the mat without waking her does not count as the mat working', () => { const n = new Night('matDrop'); n.m.mat = MAT_START; n.run(.1).drop(5, 80).run(3.5); assert.deepEqual(n.entered, ['matDrop']); assert.deepEqual(n.texts, []); });
test('walking softly when she should wake: the walk repeats once you stop', () => { const n = new Night('walk'); n.m.mat = MAT_WALK; n.walk(55, 1.13).run(2.5); assert.deepEqual(n.entered, []); n.run(1); assert.deepEqual(n.entered, ['walk']); });
test('walking fast when she should sleep: the slow walk repeats and says "Slower." again', () => { const n = new Night('slow'); n.m.mat = MAT_WALK; n.walk(113, .55).run(4); assert.deepEqual(n.entered, ['slow']); assert.equal(n.s.says.main, 'Slower.'); assert.ok(!n.texts.some(t => t.startsWith('She slept'))); });
test('only slow steps count as slow steps', () => { const n = new Night('slow').run(.1); for (let i = 0; i < 5; i++) n.s.footstep(n.t, true); n.s.footstep(n.t, false); n.run(1.5); assert.equal(n.s.step, 'slow'); n.s.footstep(n.t, true); n.run(1); assert.equal(n.s.step, 'free'); });
test('free play goes on forever and still says when she wakes', () => { const n = new Night('free').run(20); assert.equal(n.s.says, null); n.m.mat = null; n.drop().run(2); assert.equal(n.s.says.main, 'You woke her.'); n.run(3); assert.equal(n.s.step, 'free'); assert.equal(n.s.says, null); n.drop().run(2); assert.equal(n.s.says.main, 'You woke her.'); });
test('Again goes back to the first step', () => { const n = new Night('free').run(1); n.s.enter('quiet', n.t); n.run(1); assert.equal(n.s.says.main, 'Someone sleeps below.'); });
