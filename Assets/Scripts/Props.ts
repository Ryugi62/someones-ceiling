// Things that stand in the real room: the words, the play mat, the Again button and the footprints.
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { Interactor } from "InteractionKit.lspkg/Core/Interactor/Interactor";
import { P3, RingMesh, rgb, RoundRectFill, RoundRectLines } from "./LineMesh";
import { MAT_SIZE, Spot } from "./SleepModel";
import { Say } from "./Story";

const CREAM = "#fff6e6";
const EM = 43.886; // text size that makes one em 1 cm tall
const FARTHEST = 600; // cm, how far away the mat can be dragged
export const AIMED_AT = 1.2; // how much brighter the toy and the mat's border get while a hand aims at or holds them

const dim = (c: P3, k: number): P3 => c.map((v) => v * k) as P3;
const child = (name: string, parent: SceneObject): SceneObject => {
  const o = global.scene.createSceneObject(name);
  o.setParent(parent);
  return o;
};
const face = (t: Transform, eye: vec3): void => {
  const d = eye.sub(t.getWorldPosition());
  if (Math.hypot(d.x, d.z) > 5) t.setWorldRotation(quat.lookAt(d.normalize(), vec3.up()));
};

function write(o: SceneObject, size: number, color: P3): Text {
  const text = o.createComponent("Component.Text") as Text;
  text.weight = 600; // the built-in sans, semi-bold
  text.size = size * EM;
  text.lineSpacing = 0.86;
  text.textFill.color = new vec4(color[0], color[1], color[2], 1);
  text.horizontalAlignment = HorizontalAlignment.Center;
  text.verticalAlignment = VerticalAlignment.Center;
  text.horizontalOverflow = HorizontalOverflow.Overflow;
  text.verticalOverflow = VerticalOverflow.Overflow;
  return text;
}

function pinchBox(o: SceneObject, size: vec3): Interactable {
  const collider = o.createComponent("Physics.ColliderComponent") as ColliderComponent;
  const box = Shape.createBoxShape();
  box.size = size;
  collider.shape = box;
  collider.fitVisual = false;
  return o.createComponent(Interactable.getTypeName()) as Interactable;
}

/** One text at a time. */
export class Words {
  private object: SceneObject;
  private main: Text;
  private small: Text;

  constructor(parent: SceneObject) {
    this.object = child("Words", parent);
    this.main = write(this.object, 11.4, rgb(CREAM));
    const below = child("Small Words", this.object);
    below.getTransform().setLocalPosition(new vec3(0, -11, 0));
    this.small = write(below, 6.3, rgb("#ffe2b4"));
    this.object.enabled = false;
  }

  show(say: Say | null, at: P3, eye: vec3): void {
    this.object.enabled = say !== null;
    if (!say) return;
    if (this.main.text !== say.main) this.main.text = say.main;
    if (this.small.text !== (say.small ?? "")) this.small.text = say.small ?? "";
    this.object.getTransform().setLocalPosition(new vec3(at[0], at[1], at[2]));
    face(this.object.getTransform(), eye);
  }
}

/** 130 x 96. Pinch and drag: it stays under the ray, on the floor. */
export class PlayMat {
  readonly object: SceneObject;
  onDropped: () => void = () => {};
  spot: Spot = { x: 0, z: 0 };
  canDrag = true;
  private goal: Spot | null = null;
  private grip: Spot | null = null;
  private fill: RoundRectFill;
  private lines: RoundRectLines;
  private hovered = false;
  private bright = false;

  constructor(private root: SceneObject, material: Material) {
    const { w, d } = MAT_SIZE;
    this.object = child("Play Mat", root);
    const green = rgb("#7ff0c4");
    const grid: number[][] = [];
    for (let i = 1; i < 8; i++) grid.push([-w / 2 + (i * w) / 8, -d / 2 + 2, -w / 2 + (i * w) / 8, d / 2 - 2]);
    for (let i = 1; i < 6; i++) grid.push([-w / 2 + 2, -d / 2 + (i * d) / 6, w / 2 - 2, -d / 2 + (i * d) / 6]);
    this.fill = new RoundRectFill(w, d, 6.6, dim(rgb("#5adcaa"), 0.2));
    const lines = new RoundRectLines(w, d, 6.6, 1.8, green, grid, dim(green, 0.5));
    const flat = quat.angleAxis(-Math.PI / 2, vec3.right());
    this.fill.build("Mat Surface", this.object, material).getTransform().setLocalRotation(flat);
    lines.build("Mat Lines", this.object, material).getTransform().setLocalRotation(flat);
    this.fill.light(() => 1);
    lines.light(() => 1);
    this.lines = lines;

    const pinch = pinchBox(this.object, new vec3(w, 2, d));
    pinch.onHoverEnter.add(() => {
      this.hovered = true;
      this.fill.light(() => (this.canDrag ? 2 : 1));
    });
    pinch.onHoverExit.add(() => {
      this.hovered = false;
      this.fill.light(() => 1);
    });
    pinch.onTriggerStart.add((e) => {
      const p = this.canDrag ? this.under(e.interactor) : null;
      this.grip = p ? { x: p.x - this.spot.x, z: p.z - this.spot.z } : null;
      if (p) this.goal = null;
    });
    pinch.onTriggerUpdate.add((e) => {
      const p = this.grip ? this.under(e.interactor) : null;
      if (p) this.goal = { x: p.x - this.grip!.x, z: p.z - this.grip!.z };
    });
    const end = (): void => {
      if (!this.grip) return;
      this.grip = null;
      if (this.goal) this.place(this.goal);
      this.onDropped();
    };
    pinch.onTriggerEnd.add(end);
    pinch.onTriggerEndOutside.add(end);
    pinch.onTriggerCanceled.add(end);
    this.object.enabled = false;
  }

  /** Where the hand's ray meets the floor. */
  private under(hand: Interactor): Spot | null {
    const from = hand.startPoint;
    const along = hand.direction;
    if (!from || !along || along.y > -0.05) return null;
    const base = this.root.getTransform().getWorldPosition();
    const far = (from.y - base.y) / -along.y;
    if (far < 0 || far > FARTHEST) return null;
    return { x: from.x + along.x * far - base.x, z: from.z + along.z * far - base.z };
  }

  place(spot: Spot): void {
    this.goal = null;
    this.spot = { ...spot };
    this.object.getTransform().setLocalPosition(new vec3(spot.x, 0.4, spot.z));
  }

  /** Lets go of any hand and slides over. */
  slideTo(spot: Spot): void {
    this.grip = null;
    this.goal = { ...spot };
  }

  update(dt: number): void {
    if (!this.object.enabled) this.hovered = false;
    const bright = this.canDrag && (this.hovered || this.grip !== null);
    if (bright !== this.bright) {
      this.bright = bright;
      this.lines.light((_x, _y, _z, group) => (group === 0 && bright ? AIMED_AT : 1)); // only the border
    }
    if (!this.goal) return;
    const goal = this.goal;
    const u = 1 - Math.exp(-dt * (this.grip ? 25 : 6));
    this.place({ x: this.spot.x + (goal.x - this.spot.x) * u, z: this.spot.z + (goal.z - this.spot.z) * u });
    if (this.grip || Math.hypot(goal.x - this.spot.x, goal.z - this.spot.z) > 0.2) this.goal = goal;
    else this.place(goal);
  }
}

/** 32 x 12 pill. */
export class AgainButton {
  readonly object: SceneObject;

  constructor(parent: SceneObject, material: Material, onPinch: () => void) {
    this.object = child("Again Button", parent);
    this.object.getTransform().setLocalPosition(new vec3(12, 7, -178));
    const fill = new RoundRectFill(32, 12, 6, dim(rgb(CREAM), 0.16));
    fill.build("Pill Surface", this.object, material);
    fill.light(() => 1);
    const edge = new RoundRectLines(32, 12, 6, 0.56, rgb(CREAM));
    edge.build("Pill Edge", this.object, material);
    edge.light(() => 1);
    write(child("Pill Text", this.object), 5.75, rgb(CREAM)).text = "Again";
    const pinch = pinchBox(this.object, new vec3(38, 18, 3));
    pinch.onHoverEnter.add(() => fill.light(() => 2.5));
    pinch.onHoverExit.add(() => fill.light(() => 1));
    pinch.onTriggerEnd.add(onPinch);
    this.object.enabled = false;
  }

  update(eye: vec3): void {
    if (this.object.enabled) face(this.object.getTransform(), eye);
  }
}

/** Rings where feet came down: big and orange for a loud step, small and green for a soft one. */
export class Footprints {
  private prints: { mesh: RingMesh; object: SceneObject }[] = [];
  private parent: SceneObject;
  private level = 1;

  constructor(root: SceneObject, private material: Material) {
    this.parent = child("Footprints", root);
  }

  add(x: number, z: number, loud: boolean): void {
    const mesh = loud ? new RingMesh(rgb("#ff8a66"), 7 / 9.5, 40) : new RingMesh(rgb("#7ff0c4"), 3 / 5, 40);
    const object = mesh.build(loud ? "Loud Step" : "Soft Step", this.parent, this.material);
    object.getTransform().setLocalPosition(new vec3(x, 0.5, z));
    object.getTransform().setLocalScale(vec3.one().uniformScale(loud ? 9.5 : 5));
    mesh.light(() => this.level);
    this.prints.push({ mesh, object });
    if (this.prints.length > 24) this.prints.shift()!.object.destroy();
  }

  light(level: number): void {
    if (level === this.level) return;
    this.level = level;
    for (const p of this.prints) p.mesh.light(() => level);
  }

  clear(): void {
    for (const p of this.prints) p.object.destroy();
    this.prints = [];
  }
}
