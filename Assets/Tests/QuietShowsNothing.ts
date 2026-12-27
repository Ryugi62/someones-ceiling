// Done criterion 1: with no sound, nothing is drawn below the floor.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { nextFrame } from "Leaf.lspkg/Utils/common/Utils";
import { drawnUnder, expectRoomExists, pinchable } from "./CeilingTestTools";

const WATCH = 5; // seconds, once the toy is there

@component
export class QuietShowsNothing extends Scenario {
  async run(): Promise<void> {
    expectRoomExists();
    const check = (): void => {
      expect(drawnUnder("Room Below").join(", "), "drawn below the floor").toBe("");
      expect(drawnUnder("Sound Rings").join(", "), "rings drawn").toBe("");
    };
    check();
    await pinchable("Toy Car", 8000); // the Lens is running and waits for the first drop
    const start = getTime();
    let frames = 0;
    while (getTime() - start < WATCH) {
      check();
      frames++;
      await nextFrame();
    }
    expect(frames, "frames watched").toBeGreaterThan(30);
  }
}
