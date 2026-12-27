// The order of things and the words on screen. No Lens Studio API in here, so it can be tested with plain Node.
// quiet -> hold -> bare (toy on the bare floor) -> mat -> matDrop (same toy, on the mat) -> walk -> slow -> free
import type { Spot } from "./SleepModel";

export type Step = "quiet" | "hold" | "bare" | "mat" | "matDrop" | "walk" | "slow" | "free";
/** Words, and where they stand: cm, real floor at y 0, forward -z. "bed" is toward her bed, "ahead" is where you look. */
export type Say = { main: string; small?: string; at: [number, number, number] | "bed" | "ahead" };

export const SAY = {
  sleeps: { main: "Someone sleeps below.", at: [0, 30, -330] } as Say,
  letGo: { main: "Let go.", at: [0, 4, -225] } as Say,
  wokeByToy: { main: "You woke her.", at: [0, 30, -235] } as Say,
  drag: { main: "Drag the mat.", at: [0, 14, -281] } as Say,
  still: { main: "Still asleep.", at: [0, 30, -245] } as Say,
  walkOver: { main: "Walk over the mat.\nThen look back.", at: "bed" } as Say,
  wokeByFoot: { main: "You woke her.", at: "bed" } as Say,
  lesson: { main: "Mats stop toys.\nNot feet.", at: "bed" } as Say,
  goBack: { main: "Go back.\nSlower.", at: "bed" } as Say,
  lookBack: { main: "Look back.", at: "ahead" } as Say,
  end: { main: "She slept through it.", small: "1 mat, 6 slow steps", at: "bed" } as Say,
};

const STEPS_NEEDED = 6;
const WAIT = 3; // seconds before a step that did nothing starts over
const NEAR_BED = 100; // cm. Closer than this, the bed is under you and gives no direction

/** A place on the floor this far from the viewer toward the bed, or where they look if there is no bed or it is too near. */
export function ahead(viewer: Spot, look: Spot, bed: Spot | null, far: number, right = 0): Spot {
  let { x, z } = look;
  if (bed && Math.hypot(bed.x - viewer.x, bed.z - viewer.z) > NEAR_BED) {
    x = bed.x - viewer.x;
    z = bed.z - viewer.z;
  }
  const l = Math.hypot(x, z) || 1;
  return { x: viewer.x + (x * far - z * right) / l, z: viewer.z + (z * far + x * right) / l };
}

export class Story {
  step: Step = "quiet";
  says: Say | null = null;

  private since = 0;
  private held = false;
  private landed = -1; // when the toy hit the floor
  private onMat = false;
  private placed = false;
  private steps = 0;
  private softSteps = 0;
  private lastStep = 0;
  private lastSound: "toy" | "foot" = "toy";
  private softDone = -1; // when the last soft step that was needed came
  private wokeAt = -1;
  private metAt = -1; // when she was first in view, awake

  /** You woke her with your feet and have not looked at her yet. She waits for you. */
  get unseen(): boolean {
    return this.step === "walk" && this.wokeAt >= 0 && this.metAt < 0;
  }

  enter(step: Step, now: number): Step {
    this.step = step;
    this.since = now;
    this.says = null;
    this.held = false;
    this.landed = -1;
    this.placed = false;
    this.steps = 0;
    this.softSteps = 0;
    this.softDone = -1;
    this.wokeAt = -1;
    this.metAt = -1;
    return step;
  }

  grab(): void {
    this.held = true;
  }

  impact(now: number, onMat: boolean): void {
    if (this.step === "quiet" || this.step === "hold") this.enter("bare", now);
    this.held = false;
    this.landed = now;
    this.onMat = onMat;
    this.lastSound = "toy";
  }

  matPlaced(_now: number): void {
    this.placed = true;
  }

  footstep(now: number, soft: boolean): void {
    this.steps++;
    if (soft && ++this.softSteps === STEPS_NEEDED) this.softDone = now;
    this.lastStep = now;
    this.lastSound = "foot";
  }

  /** Every frame. inView: is she, or her bed while she sleeps, in view. Returns a step when one starts, also when the same one starts over. */
  update(now: number, awake: boolean, inView: boolean): Step | null {
    if (awake && this.wokeAt < 0) this.wokeAt = now;
    if (awake && inView && this.metAt < 0) this.metAt = now;
    const woke = this.wokeAt >= 0;
    const t = now - this.since;
    const up = now - this.wokeAt;
    const wokeText = this.lastSound === "toy" ? SAY.wokeByToy : SAY.wokeByFoot;
    this.says = woke && awake && up > 0.6 ? wokeText : null;

    switch (this.step) {
      case "quiet":
        this.says = t > 0.5 && t < 3 ? SAY.sleeps : null;
        return t > 3.6 ? this.enter("hold", now) : null;
      case "hold":
        this.says = this.held ? SAY.letGo : null;
        return null;
      case "bare":
        if (woke) return awake ? null : this.enter("mat", now);
        return t > WAIT ? this.enter("hold", now) : null;
      case "walk":
        if (this.unseen) {
          this.says = up > 1.2 ? SAY.lookBack : null;
          return null;
        }
        if (woke) {
          const met = now - this.metAt;
          this.says = met < 1.2 ? SAY.wokeByFoot : SAY.lesson;
          return met > 3.8 ? this.enter("slow", now) : null;
        }
        this.says = t > 0.3 && this.steps === 0 ? SAY.walkOver : null;
        return this.steps >= STEPS_NEEDED && now - this.lastStep > WAIT ? this.enter("walk", now) : null;
      case "free":
        if (woke && !awake) this.wokeAt = -1;
        if (!woke && this.landed < 0 && t < 10) this.says = SAY.end;
        return null;
    }

    // mat, matDrop and slow: she should sleep on
    if (woke) return awake ? null : this.enter(this.step, now);
    if (this.step === "mat") {
      this.says = SAY.drag;
      return this.placed ? this.enter("matDrop", now) : null;
    }
    if (this.step === "matDrop") {
      const after = this.landed < 0 ? 0 : now - this.landed;
      if (!this.onMat) return after > WAIT ? this.enter("matDrop", now) : null;
      this.says = after > 1.2 ? SAY.still : null;
      return after > 3.7 ? this.enter("walk", now) : null;
    }
    const done = this.softDone >= 0 && now - this.softDone > 0.85;
    if (done && inView) return this.enter("free", now);
    this.says = done ? SAY.lookBack : this.steps === 0 ? SAY.goBack : null;
    return null;
  }
}
