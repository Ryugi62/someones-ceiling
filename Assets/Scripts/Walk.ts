// Counts footsteps from where the head is. No Lens Studio API in here, so it can be tested with plain Node.
export type Footstep = { x: number; z: number; speed: number };

const JUMP = 100; // cm in one frame: tracking moved, not the person
const SWAY = 3; // cm. Less than this is standing
const PAUSE = 0.5; // seconds of standing before the step's clock stops

export class Walk {
  private from: { x: number; z: number } | null = null; // the last footprint
  private last = { x: 0, z: 0 };
  private rest = { x: 0, z: 0 };
  private resting = 0;
  private time = 0;
  private length: number;

  constructor(stepLength: number) {
    this.length = stepLength;
  }

  reset(): void {
    this.from = null;
  }

  /** The head's place on the floor this frame. Returns a footstep when one was just made. */
  move(x: number, z: number, dt: number): Footstep | null {
    if (!this.from || Math.hypot(x - this.last.x, z - this.last.z) > JUMP) {
      this.from = { x, z };
      this.last = { x, z };
      this.rest = { x, z };
      this.resting = 0;
      this.time = 0;
      return null;
    }
    this.last = { x, z };
    if (Math.hypot(x - this.rest.x, z - this.rest.z) > SWAY) {
      this.rest = { x, z };
      this.resting = 0;
    } else this.resting += dt;
    if (this.resting < PAUSE) this.time += dt;
    else if (this.resting - dt < PAUSE) this.time = Math.max(0, this.time - (this.resting - dt)); // take the standing back out

    const distance = Math.hypot(x - this.from.x, z - this.from.z);
    if (distance < this.length) return null;
    const speed = distance / Math.max(dt, this.time);
    this.from = { x, z };
    this.time = 0;
    return { x, z, speed };
  }
}
