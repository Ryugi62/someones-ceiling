// Shared by the LEAF scenarios: a simulated right hand, and what is drawn right now.
// The scenarios only look at objects by name and at whether their visuals are on. They never call into the Lens's scripts.
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { findInteractableByName, isEnabled } from "Leaf.lspkg/Interactors/InteractableUtils";
import { LeafSingleHandInteractor } from "Leaf.lspkg/Interactors/interactor/handInput/LeafHandInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { findInScene, findSceneObjectByName, nextFrame, waitUntil } from "Leaf.lspkg/Utils/common/Utils";

export const BELOW = ["Bedroom", "Girl Asleep", "Girl Awake", "Lamp Glow"];

/** LEAF's own drag moves by a step per frame. The mat has to reach a place, so this one takes the place. */
export class TestHand extends LeafSingleHandInteractor {
  constructor() {
    super("right");
  }

  /** Aims from the eyes, like a far pinch, holds, moves the aim to the place, and lets go. */
  async dragTo(target: Interactable, eye: vec3, place: vec3, seconds: number): Promise<void> {
    await this.enterHover(target);
    this.startPoint = eye;
    await nextFrame();
    this.startSelecting();
    await nextFrame();
    await nextFrame();
    const from = this.endPoint;
    const start = getTime();
    let u = 0;
    while (u < 1) {
      u = Math.min(1, (getTime() - start) / seconds);
      this.endPoint = vec3.lerp(from, place, u);
      await nextFrame();
    }
    for (let i = 0; i < 20; i++) await nextFrame(); // the mat follows a little behind
    this.stopSelecting();
    await nextFrame();
    await nextFrame();
    await this.exitHover();
  }
}

export function named(name: string): SceneObject {
  const o = findSceneObjectByName(name);
  if (!o) throw new Error(`No object named "${name}"`);
  return o;
}

/** Waits until it can be pinched. */
export async function pinchable(name: string, ms: number): Promise<Interactable> {
  await waitUntil(
    () => isEnabled(findInteractableByName(name)),
    ms,
    () => `"${name}" cannot be pinched yet`,
  );
  return findInteractableByName(name)!;
}

const visuals = (root: SceneObject): RenderMeshVisual[] =>
  findInScene<RenderMeshVisual>((o) => (o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual) ?? undefined, root);

const shows = (v: RenderMeshVisual): boolean => v.enabled && v.getSceneObject().isEnabledInHierarchy;

export const drawn = (name: string): boolean => visuals(named(name)).some(shows);

/** Names of everything drawn under this object. */
export const drawnUnder = (name: string): string[] =>
  visuals(named(name))
    .filter(shows)
    .map((v) => v.getSceneObject().name);

/** The room, the girl twice and the lamp must exist, or "nothing is drawn" would prove nothing. */
export function expectRoomExists(): void {
  const names = visuals(named("Room Below")).map((v) => v.getSceneObject().name);
  for (const name of BELOW) expect(names.includes(name), `"${name}" should be under "Room Below"`).toBe(true);
  expect(visuals(named("Sound Rings")).length, "sound rings that exist").toBeGreaterThan(0);
}
