// Done criterion 3: dropping the same toy on the mat does not wake her.
// Plays the Lens from its start: toy on the bare floor (she wakes), drag the mat under the toy, drop the toy again.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { nextFrame, waitUntil } from "Leaf.lspkg/Utils/common/Utils";
import { drawn, drawnUnder, named, pinchable, TestHand } from "./CeilingTestTools";

const WATCH = 3; // seconds after the landing. On the bare floor she is up in under one

@component
export class ToyOnMatDoesNotWake extends Scenario {
  async run(): Promise<void> {
    const hand = new TestHand();
    const toy = await pinchable("Toy Car", 8000);
    const start = toy.getTransform().getLocalPosition();
    const woke = waitUntil(() => drawn("Girl Awake"), 6000, () => "the bare floor did not wake her");
    await hand.trigger(toy);
    await woke;

    const mat = await pinchable("Play Mat", 10000);
    const floor = named("Floor Root").getTransform().getWorldPosition();
    const eye = floor.add(new vec3(0, 160, 0));
    await hand.dragTo(mat, eye, floor.add(new vec3(start.x, 0, start.z)), 1.2);
    const spot = mat.getTransform().getLocalPosition();
    expect(Math.abs(spot.x - start.x), "cm from the mat's middle to the toy, x").toBeLessThan(55);
    expect(Math.abs(spot.z - start.z), "cm from the mat's middle to the toy, z").toBeLessThan(38);

    // Placed: the toy goes back up.
    await waitUntil(() => toy.getTransform().getLocalPosition().distance(start) < 1, 3000, () => "the toy did not come back up");
    await waitUntil(() => !drawn("Girl Awake") && drawnUnder("Sound Rings").length === 0, 3000, () => "the room did not settle");
    const landed = waitUntil(() => drawnUnder("Sound Rings").length > 0, 6000, () => "no ring from the mat");
    await hand.trigger(toy);
    await landed;
    expect(toy.getTransform().getLocalPosition().y, "toy height on the mat").toBeCloseTo(1);

    const since = getTime();
    while (getTime() - since < WATCH) {
      expect(drawn("Girl Awake"), "she is up").toBe(false);
      await nextFrame();
    }
  }
}
