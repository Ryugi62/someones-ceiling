// Done criterion 2: dropping the toy on the bare floor sends out a ring, reveals the room below, and wakes her.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { waitUntil } from "Leaf.lspkg/Utils/common/Utils";
import { drawn, drawnUnder, expectRoomExists, named, pinchable, TestHand } from "./CeilingTestTools";

@component
export class ToyOnFloorWakes extends Scenario {
  async run(): Promise<void> {
    expectRoomExists();
    const toy = await pinchable("Toy Car", 8000);
    expect(named("Play Mat").isEnabledInHierarchy, "a mat on the floor").toBe(false);
    expect(drawnUnder("Room Below").join(", "), "drawn below before the drop").toBe("");
    expect(drawnUnder("Sound Rings").join(", "), "rings before the drop").toBe("");
    const height = toy.getTransform().getLocalPosition().y;

    const hand = new TestHand();
    const ring = waitUntil(() => drawnUnder("Sound Rings").length > 0, 6000, () => "no ring");
    const room = waitUntil(() => drawn("Bedroom"), 6000, () => "the room did not show");
    const awake = waitUntil(() => drawn("Girl Awake") && !drawn("Girl Asleep"), 6000, () => "she did not wake");
    await hand.trigger(toy); // pinch, and let go
    await ring;
    await room;
    await awake;
    const y = toy.getTransform().getLocalPosition().y;
    expect(height - y, "cm the toy fell").toBeGreaterThan(20);
    expect(y, "toy height on the bare floor").toBeCloseTo(0);
  }
}
