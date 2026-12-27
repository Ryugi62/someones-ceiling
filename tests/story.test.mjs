import test from 'node:test'; import assert from 'node:assert/strict';
import { ahead, Story } from '../Assets/Scripts/Story.ts';
import { SleepModel, footStrength, toyStrength, MAT_START, STEP_LENGTH } from '../Assets/Scripts/SleepModel.ts';
import { Walk } from '../Assets/Scripts/Walk.ts';
const DT = 1 / 60, OUT = [[0,0],[0,-190],[80,-370]], HOME = [[80,-370],[0,-190],[0,12]];
const WALK_OVER = 'Walk over the mat.\nThen look back.', WOKE = 'You woke her.', LESSON = 'Mats stop toys.\nNot feet.', GO_BACK = 'Go back.\nSlower.', LOOK_BACK = 'Look back.', END = 'She slept through it. | 1 mat, 6 slow steps';

// Story, SleepModel and Walk together, the way the Lens runs them. inView is whether she (or her bed) is in the camera's view.
class Night {
  constructor(step = 'quiet') { this.t = 0; this.at = [0, 0]; this.inView = false; this.m = new SleepModel(); this.w = new Walk(STEP_LENGTH); this.s = new Story(); this.texts = []; this.entered = []; this.s.enter(step, 0); if (step !== 'quiet' && step !== 'hold') this.m.mat = MAT_START; }
  get awake() { return this.m.awakeAt !== null && this.t >= this.m.awakeAt; }
  get text() { return this.s.says ? [this.s.says.main, this.s.says.small].filter(Boolean).join(' | ') : ''; }
  frame() { this.t += DT; this.m.decay(DT);
    if (['walk', 'slow', 'free'].includes(this.s.step)) { const p = this.w.move(...this.at, DT); if (p) this.s.footstep(this.t, this.m.hit(p.x, p.z, footStrength(p.speed), this.t, 'foot') <= 0.14); }
    this.m.settle(this.t); if (this.s.unseen) this.m.stayAwake(this.t);
    const c = this.s.update(this.t, this.awake, this.inView);
    if (c) { this.entered.push(c); if (c !== 'free') { this.m.reset(); this.w.reset(); } if (c === 'mat') this.m.mat = null; if (c === 'matDrop') this.m.mat = MAT_START; }
    if (this.text && this.text !== this.texts.at(-1)) this.texts.push(this.text); }
  run(seconds) { for (const end = this.t + seconds; this.t < end;) this.frame(); return this; }
  look(inView) { this.inView = inView; return this; }
  drop(height = 45, x = 0) { this.m.hit(x, -215, toyStrength(height), this.t, 'toy'); this.s.impact(this.t, this.m.onMat(x, -215)); return this; }
  go(path, speed) { this.at = path[0]; this.frame(); for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / speed / DT);
    for (let k = 1; k <= n; k++) { this.at = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; this.frame(); } } return this; }
}

test('the whole story, one text at a time, in the exact words of the brief', () => {
  const n = new Night().look(true).run(4); assert.equal(n.s.step, 'hold');
  n.s.grab(); n.run(.5).drop(); assert.equal(n.s.step, 'bare');
  n.run(4); assert.equal(n.s.step, 'mat');
  n.run(1); n.s.matPlaced(n.t); n.run(.1); assert.equal(n.s.step, 'matDrop');
  n.s.grab(); n.run(.5).drop().run(4.2); assert.equal(n.s.step, 'walk');
  n.look(false).go(OUT, 113).run(.5).look(true).run(4.5); assert.equal(n.s.step, 'slow');
  n.look(false).go(HOME, 55).run(2); assert.equal(n.s.step, 'slow'); n.look(true).run(.1); assert.equal(n.s.step, 'free');
  assert.deepEqual(n.texts, ['Someone sleeps below.', 'Let go.', WOKE, 'Drag the mat.', 'Still asleep.', WALK_OVER, WOKE, LESSON, GO_BACK, LOOK_BACK, END]);
  assert.deepEqual(n.entered, ['hold', 'mat', 'matDrop', 'walk', 'slow', 'free']);
});
test('nothing is said while the toy waits, "Let go." only while it is held', () => { const n = new Night('hold').run(5); assert.equal(n.s.says, null); n.s.grab(); n.run(.1); assert.equal(n.text, 'Let go.'); });
test('a drop too low to wake her: only the toy step repeats', () => { const n = new Night('hold').run(1).drop(5).run(3.2); assert.equal(n.s.step, 'hold'); assert.deepEqual(n.texts, []); });
test('toy dropped beside the mat wakes her: that step repeats after her 3 seconds', () => {
  const n = new Night('matDrop').run(.1).drop(45, -70).run(3.4); assert.equal(n.text, WOKE); assert.deepEqual(n.entered, []);
  n.run(.3); assert.deepEqual(n.entered, ['matDrop']); assert.equal(n.s.says, null); });
test('toy dropped off the mat without waking her does not count as the mat working', () => { const n = new Night('matDrop').run(.1).drop(5, 80).run(3.5); assert.deepEqual(n.entered, ['matDrop']); assert.deepEqual(n.texts, []); });

test('"Walk over the mat." from 0.3 s until the first footstep', () => { const n = new Night('walk').run(.25); assert.equal(n.text, ''); n.run(.1); assert.equal(n.text, WALK_OVER); n.run(20); assert.equal(n.text, WALK_OVER); n.go([[0, 0], [0, -70]], 113); assert.equal(n.text, ''); });
test('not turning round after waking her: nothing, then "Look back.", and she stays awake', () => {
  const n = new Night('walk').run(1).go(OUT, 113); while (!n.awake) n.frame();
  n.run(1.1); assert.equal(n.text, ''); n.run(.2); assert.equal(n.text, LOOK_BACK);
  n.run(30); assert.equal(n.text, LOOK_BACK); assert.ok(n.awake); assert.deepEqual(n.entered, []); });
test('turning late still gives 1.2 s and 2.6 s, and she stays awake 3 s from then', () => {
  const n = new Night('walk').run(1).go(OUT, 113).run(15).look(true); n.frame(); const seen = n.t; assert.equal(n.text, WOKE);
  n.look(false); // looking away again changes nothing
  const lasts = {}; let lay = 0; while (n.s.step === 'walk') { lasts[n.text] = (lasts[n.text] ?? 0) + DT; if (!n.awake && !lay) lay = n.t - seen; n.frame(); }
  assert.deepEqual(Object.keys(lasts), [WOKE, LESSON]);
  assert.ok(Math.abs(lasts[WOKE] - 1.2) < .04, String(lasts[WOKE])); assert.ok(Math.abs(lasts[LESSON] - 2.6) < .04, String(lasts[LESSON])); assert.ok(Math.abs(lay - 3) < .04, String(lay));
  assert.equal(n.s.step, 'slow'); });
test('walking softly when she should wake: the walk repeats once you stop', () => { const n = new Night('walk').go(OUT, 55).run(2.5); assert.deepEqual(n.entered, []); n.run(1); assert.deepEqual(n.entered, ['walk']); });

test('not turning round at the end keeps "Look back."', () => { const n = new Night('slow').run(.1); assert.equal(n.text, GO_BACK); n.go(HOME, 55).run(1); assert.equal(n.text, LOOK_BACK); n.run(30); assert.equal(n.text, LOOK_BACK); assert.equal(n.s.step, 'slow'); n.look(true).run(.1); assert.equal(n.text, END); });
test('walking on after "Look back." does not make it blink', () => { const n = new Night('slow').go(HOME, 55).run(1); for (let z = 12; z < 200; z += 55 * DT) { n.at = [0, z]; n.frame(); assert.equal(n.text, LOOK_BACK); } });
test('her bed already in view at the end: straight to the last words', () => { const n = new Night('slow').look(true).go(HOME, 55).run(1); assert.equal(n.s.step, 'free'); assert.deepEqual(n.texts, [GO_BACK, END]); });
test('walking fast when she should sleep: the slow walk repeats and says "Go back." again', () => { const n = new Night('slow').go(HOME, 113).run(4); assert.deepEqual(n.entered, ['slow']); assert.deepEqual(n.texts, [GO_BACK, WOKE, GO_BACK]); });
test('only slow steps count as slow steps', () => { const n = new Night('slow').look(true).run(.1); for (let i = 0; i < 5; i++) n.s.footstep(n.t, true); n.s.footstep(n.t, false); n.run(1.5); assert.equal(n.s.step, 'slow'); n.s.footstep(n.t, true); n.run(1); assert.equal(n.s.step, 'free'); });
test('free play goes on forever and still says when she wakes', () => { const n = new Night('free').run(20); assert.equal(n.s.says, null); n.m.mat = null; n.drop().run(2); assert.equal(n.text, WOKE); n.run(3); assert.equal(n.s.step, 'free'); assert.equal(n.s.says, null); n.drop().run(2); assert.equal(n.text, WOKE); });
test('Again goes back to the first step', () => { const n = new Night('free').run(1); n.s.enter('quiet', n.t); n.run(1); assert.equal(n.text, 'Someone sleeps below.'); });

test('words and the Again button stand where the brief says', () => {
  const bed = { x: -10, z: -240 }, north = { x: 0, z: -1 }, south = { x: 0, z: 1 };
  const at = (...a) => { const p = ahead(...a); return [Math.round(p.x), Math.round(p.z)]; };
  assert.deepEqual(at({ x: 0, z: 0 }, south, bed, 215), [-9, -215]);
  assert.deepEqual(at({ x: 80, z: -370 }, north, bed, 215), [-42, -193]);
  assert.deepEqual(at({ x: 0, z: 12 }, south, null, 215), [0, 227]);
  assert.deepEqual(at({ x: 0, z: 12 }, north, bed, 215), [-9, -203]);
  assert.deepEqual(at({ x: 0, z: 12 }, north, bed, 150, 42), [36, -140]);
  assert.deepEqual(at({ x: -10, z: -150 }, { x: 0, z: .5 }, bed, 215), [-10, 65]); // too near the bed to point at it
});
