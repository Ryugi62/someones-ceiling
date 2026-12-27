// What a sound does to the person sleeping below. No Lens Studio API in here, so it can be tested with plain Node.
// Strength is 0 to 1. It is a value we chose, not decibels. Only the two mat factors come from measurements:
// on Korean heated floors, mats cut light impacts by 23-27 dB and heavy ones by 1-4 dB (read from figure 3 of
// https://dael.euracoustics.org/confs/fa2025/data/articles/000618.pdf), taking 10 dB as half as loud.
export type Kind = "toy" | "foot";
export type Spot = { x: number; z: number };

export const MAT_SIZE = { w: 130, d: 96 };
export const MAT_START: Spot = { x: 0, z: -215 };
export const MAT_FACTOR = { toy: 0.18, foot: 0.85 };
export const STEP_LENGTH = 62;
const HEAD: Spot = { x: -70, z: -240 };
const DEPTH = 221; // from the floor down to the pillow
const WAKE_AT = 0.6;
const WAKE_DELAY = 0.55;
const AWAKE_FOR = 3;
const FORGET_PER_SECOND = 0.05;

export const toyStrength = (height: number): number => Math.min(1, 0.82 * Math.sqrt(Math.max(0, height) / 45));
export const footStrength = (cmPerSecond: number): number =>
  Math.min(0.35, Math.max(0.07, 0.09 + ((cmPerSecond - 55) / 58) * 0.13));

export class SleepModel {
  mat: Spot | null = null;
  sum = 0;
  awakeAt: number | null = null;

  onMat(x: number, z: number): boolean {
    return this.mat !== null && Math.abs(x - this.mat.x) < MAT_SIZE.w / 2 && Math.abs(z - this.mat.z) < MAT_SIZE.d / 2;
  }

  /** A sound at a spot on the floor. Returns how strong it still is after the mat. */
  hit(x: number, z: number, strength: number, now: number, kind: Kind): number {
    const s = this.onMat(x, z) ? strength * MAT_FACTOR[kind] : strength;
    const d = Math.sqrt((x - HEAD.x) ** 2 + (z - HEAD.z) ** 2 + DEPTH ** 2);
    this.sum = Math.min(1.2, this.sum + s * Math.min(1, (DEPTH / d) ** 2));
    if (this.sum >= WAKE_AT && this.awakeAt === null) this.awakeAt = now + WAKE_DELAY;
    return s;
  }

  decay(seconds: number): void {
    this.sum = Math.max(0, this.sum - seconds * FORGET_PER_SECOND);
  }

  /** If she is awake, her time awake starts over from now. */
  stayAwake(now: number): void {
    if (this.awakeAt !== null) this.awakeAt = Math.max(this.awakeAt, now);
  }

  /** True once, at the moment she falls back asleep. */
  settle(now: number): boolean {
    if (this.awakeAt === null || now < this.awakeAt + AWAKE_FOR) return false;
    this.reset();
    return true;
  }

  reset(): void {
    this.sum = 0;
    this.awakeAt = null;
  }
}
