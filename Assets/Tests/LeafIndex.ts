// LEAF scenarios for the done criteria in devpost/design-brief.md.
// Criteria 4 and 5 (walking over the mat at 113 and 55 cm/s) are not here: LEAF moves hands, not the head,
// so it cannot walk. They are checked by the logged walk that drives the preview's head from outside the Lens.
import { scenariosIndex } from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator";
import { ScenarioMetadata } from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata";
import { QuietShowsNothing } from "./QuietShowsNothing";
import { ToyOnFloorWakes } from "./ToyOnFloorWakes";
import { ToyOnMatDoesNotWake } from "./ToyOnMatDoesNotWake";

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static readonly scenarios: ScenarioMetadata[] = [
    { id: "1_quiet_shows_nothing", typename: QuietShowsNothing.getTypeName() },
    { id: "2_toy_on_floor_wakes", typename: ToyOnFloorWakes.getTypeName() },
    { id: "3_toy_on_mat_does_not_wake", typename: ToyOnMatDoesNotWake.getTypeName() },
  ];
}
