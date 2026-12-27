// Someone's Ceiling. Drop a toy on your floor and see who is under it.
// Everything hangs under one root whose origin is the real floor: cm, y up, forward -z.
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation";
import { GlowDisc, LineMesh, P3, RingMesh, rgb, SolidMesh } from "./LineMesh";
import { AgainButton, AIMED_AT, Footprints, PlayMat, Words } from "./Props";
import { BED, drawRoom, drawSitting, drawSleeping, HEAD_AWAKE, LAMP } from "./RoomBelow";
import { footStrength, Kind, MAT_START, SleepModel, STEP_LENGTH, toyStrength } from "./SleepModel";
import { ahead, Say, SAY, Step, Story } from "./Story";
import { Walk } from "./Walk";

const EYE_HEIGHT = 160; // used when the floor cannot be measured
const FLOOR_SEARCH = 1; // seconds to compare surfaces after the first one is seen
const GRAVITY = 981;
const TOY_START = new vec3(0, 45, -215);
const TOY_ASIDE = new vec3(50, 40, -190); // in free play, right of the last words and above the Again button
const SOUND_SPEED = 620; // cm per second
const MAX_SOUNDS = 10;
const SOUND_LIFE = 7; // after this a sound no longer lights anything
const NIGHT_VOLUME = 0.5;
const RING_LIFE = 1.6;
const GLOW_RADIUS = 165;
const GIRL_MOST = 0.8; // light adds to the floor behind it: any brighter and red is full, so she turns yellow
const MAT_BESIDE = { x: 95, z: -215 }; // where the mat waits to be dragged
const LOUD = 0.14; // a footstep this strong after the mat leaves a loud print (normal walk .19, slow walk .09)
const WORDS = { far: 215, high: 44, endHigh: 46 }; // the words during the walks, from where you stand. The last ones clear the mat's border
const AGAIN = { far: 150, right: 42, high: 7 };
const EDGE = { ahead: 100, w: 26, h: 44 }; // her lamp's glow at the edge of the view

type Sound = { x: number; z: number; t: number; s: number };

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, v: number): number => {
  const u = clamp01((v - a) / (b - a));
  return u * u * (3 - 2 * u);
};

@component
export class SomeonesCeiling extends BaseScriptComponent {
  @input
  @hint("Unlit vertex color material")
  vertexColor!: Material;

  @input
  thud!: AudioTrackAsset;

  @input
  stepSound!: AudioTrackAsset;

  @input
  rustle!: AudioTrackAsset;

  @input
  night!: AudioTrackAsset;

  @input
  @hint("For tests: start at this step (hold, mat, matDrop, walk, slow, free). Empty = off")
  testStep: string = "";

  @input
  @hint("For tests: seconds after start to call drop(). 0 = off")
  testDropAfter: number = 0;

  @input
  @hint("For tests: stop time this many seconds after the first impact. 0 = off")
  testStopAfterImpact: number = 0;

  private camera!: Transform;
  private root!: SceneObject;
  private toy!: Transform;
  private toyObject!: SceneObject;
  private lens!: Camera;
  private toyGrab!: InteractableManipulation;
  private car!: SolidMesh;
  private toyHovered = false;
  private toyHeld = false;
  private toyBright = false;
  private toySpeaker!: AudioComponent;
  private footSpeaker!: AudioComponent;
  private girlSpeaker!: AudioComponent;
  private words!: Words;
  private said: Say | null = null;
  private wordsAt: P3 = [0, 0, 0]; // worked out once, when the words appear
  private mat!: PlayMat;
  private again!: AgainButton;
  private prints!: Footprints;
  private edge!: GlowDisc;
  private edgeTransform!: Transform;
  private room!: LineMesh;
  private sleeping!: LineMesh;
  private sitting!: LineMesh;
  private glow!: GlowDisc;
  private glowTransform!: Transform;
  private rings: { mesh: RingMesh; transform: Transform }[] = [];

  private story = new Story();
  private walk = new Walk(STEP_LENGTH);
  private wasAwake = false;
  private model = new SleepModel();
  private sounds: Sound[] = [];
  private fall: { from: number; t: number } | null = null;
  private seenAt = -99; // when the faint sleeping outline starts to show
  private lamp = 0; // 0 to 1

  private floorKnown = false;
  private hits: HitTestSession | null = null;
  private surfaces = new Map<string, number>(); // ray name, cm below the eyes
  private firstHitAt = -1;
  private clock = 0; // the Lens's own seconds, so a test can stop it
  private dt = 0;

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  private onStart(): void {
    const cameraObject = this.findCamera();
    this.camera = cameraObject.getTransform();
    this.lens = cameraObject.getComponent("Component.Camera") as Camera;
    if (!cameraObject.getComponent("Component.AudioListenerComponent"))
      cameraObject.createComponent("Component.AudioListenerComponent");

    this.root = this.child("Floor Root", this.sceneObject);
    const eye = this.camera.getWorldPosition();
    this.root.getTransform().setWorldPosition(new vec3(eye.x, eye.y - EYE_HEIGHT, eye.z));
    this.startFloorSearch();

    // Later in this list is drawn on top.
    const flat = this.glowMaterial(true);
    this.buildBelow(flat);
    const matLook = this.glowMaterial(true);
    matLook.mainPass.depthTest = true; // the toy is solid, so it hides the part of the mat behind it
    this.mat = new PlayMat(this.root, matLook);
    this.mat.onDropped = () => {
      const covered = Math.abs(TOY_START.x - this.mat.spot.x) < 55 && Math.abs(TOY_START.z - this.mat.spot.z) < 38;
      print(`[mat] at x ${this.mat.spot.x.toFixed(0)} z ${this.mat.spot.z.toFixed(0)}, under the toy ${covered}`);
      if (covered) this.story.matPlaced(this.clock);
    };
    this.prints = new Footprints(this.root, flat);
    this.buildToy();
    this.again = new AgainButton(this.root, flat, () => this.reset());
    this.words = new Words(this.root);
    this.edge = new GlowDisc();
    this.edgeTransform = this.edge.build("Edge Glow", this.root, flat).getTransform();
    this.edgeTransform.setLocalScale(new vec3(EDGE.w / 2, EDGE.h / 2, 1));
    this.toySpeaker = this.speaker("Toy Sound", this.thud);
    this.footSpeaker = this.speaker("Foot Sound", this.stepSound);
    this.girlSpeaker = this.speaker("Blanket Sound", this.rustle);
    this.girlSpeaker.getTransform().setLocalPosition(new vec3(HEAD_AWAKE[0], HEAD_AWAKE[1], HEAD_AWAKE[2]));
    this.startNight();
    this.reset();
    if (this.testStep) this.begin(this.story.enter(this.testStep as Step, this.clock));

    if (this.testDropAfter > 0) {
      const timer = this.createEvent("DelayedCallbackEvent");
      timer.bind(() => this.drop());
      timer.reset(this.testDropAfter);
    }
  }

  // --- Test hooks -------------------------------------------------------------------------------------------------

  /** Lets go of the toy from its start height. */
  drop(): void {
    this.toyObject.enabled = true;
    this.placeToy(TOY_START);
    this.letGo();
  }

  /** Back to the first step: nobody woken, nothing drawn below. The Again button does this too. */
  reset(): void {
    this.lamp = 0;
    this.dt = 0;
    this.begin(this.story.enter("quiet", this.clock));
    this.draw(this.clock);
  }

  // --- Steps ------------------------------------------------------------------------------------------------------

  /** Sets the room up for a step. The same step can begin again. */
  private begin(step: Step): void {
    print(`[story] ${step}`);
    if (step !== "free") {
      this.sounds = [];
      this.model.reset();
      this.seenAt = -99;
      this.prints.clear();
      this.walk.reset();
    }
    if (step === "quiet") this.mat.object.enabled = false;
    if (step === "mat") {
      this.mat.place(MAT_BESIDE);
      this.mat.object.enabled = true;
    }
    if (!this.mat.object.enabled && (step === "matDrop" || step === "walk" || step === "slow" || step === "free")) {
      this.mat.place(MAT_START);
      this.mat.object.enabled = true;
    }
    const walking = step === "walk" || step === "slow";
    this.mat.canDrag = !walking;

    // During the mat step the toy stays where it fell.
    if (step !== "mat") {
      this.fall = null;
      this.placeToy(step === "free" ? TOY_ASIDE : TOY_START);
      this.toyObject.enabled = step !== "quiet" && !walking;
    }
    this.toyGrab.setCanTranslate(step !== "mat");
    this.again.object.enabled = step === "free";
    if (step === "free") {
      const at = this.fromViewer("bed", AGAIN.far, AGAIN.high, AGAIN.right);
      this.again.object.getTransform().setLocalPosition(new vec3(at[0], at[1], at[2]));
      print(`[again] at ${at.map((v) => v.toFixed(0)).join(", ")}`);
    }
  }

  /** A place this far from the viewer: toward her bed, or where they look. */
  private fromViewer(toward: "bed" | "ahead", far: number, high: number, right = 0): P3 {
    const p = this.camera.getWorldPosition().sub(this.root.getTransform().getWorldPosition());
    const look = this.camera.getWorldRotation().multiplyVec3(new vec3(0, 0, -1));
    const at = ahead(p, look, toward === "bed" ? { x: BED[0], z: BED[2] } : null, far, right);
    return [at.x, high, at.z];
  }

  private takeSteps(now: number): void {
    if (this.story.step !== "walk" && this.story.step !== "slow" && this.story.step !== "free") return;
    const p = this.camera.getWorldPosition().sub(this.root.getTransform().getWorldPosition());
    const step = this.walk.move(p.x, p.z, this.dt);
    if (!step) return;
    const strength = footStrength(step.speed);
    print(`[step] ${step.speed.toFixed(0)} cm/s, strength ${strength.toFixed(3)}, at x ${p.x.toFixed(0)} z ${p.z.toFixed(0)}`);
    const s = this.sound(p.x, p.z, strength, now, "foot");
    this.prints.add(p.x, p.z, s > LOUD);
    this.story.footstep(now, s <= LOUD);
  }

  // --- Floor ------------------------------------------------------------------------------------------------------

  private findCamera(): SceneObject {
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
      const o = global.scene.getRootObject(i);
      if (o.getComponent("Component.DeviceTracking")) return o;
    }
    throw new Error("No camera with DeviceTracking at the top of the scene");
  }

  private startFloorSearch(): void {
    try {
      const module = require("LensStudio:WorldQueryModule") as WorldQueryModule;
      this.hits = module.createHitTestSession();
      this.hits.start();
    } catch (e) {
      print("[floor] hit test not available: " + e);
    }
  }

  /** Straight down from the head, and around the toy's landing spot, because depth may only cover what is in view. */
  private searchFloor(): void {
    const eye = this.camera.getWorldPosition();
    const base = this.root.getTransform().getWorldPosition();
    const aims: [string, vec3][] = [["straight down", new vec3(eye.x, eye.y - 300, eye.z)]];
    for (const x of [-90, 0, 90]) {
      const spot = base.add(new vec3(x, 0, TOY_START.z));
      aims.push(["toy spot x " + x, eye.add(spot.sub(eye).uniformScale(1.6))]);
    }
    if (this.hits)
      for (const [name, end] of aims)
        this.hits.hitTest(eye, end, (hit) => {
          if (!hit || this.floorKnown || hit.normal.y < 0.9) return;
          const below = eye.y - hit.position.y;
          if (below < 100 || below > 220) return;
          this.surfaces.set(name, below);
          if (this.firstHitAt < 0) this.firstHitAt = getTime();
        });
    // The floor is only found once you look down at it, so this waits as long as it takes, or until the first drop.
    if (this.firstHitAt >= 0 && getTime() - this.firstHitAt > FLOOR_SEARCH) this.endFloorSearch(eye);
  }

  /** The floor is the lowest level surface: a table or a sofa is above it. */
  private endFloorSearch(eye: vec3): void {
    this.floorKnown = true;
    if (this.hits) this.hits.stop();
    if (this.surfaces.size === 0) {
      print(`[floor] not found, using ${EYE_HEIGHT} cm`);
      return;
    }
    const below = Math.max(...Array.from(this.surfaces.values()));
    const p = this.root.getTransform().getWorldPosition();
    this.root.getTransform().setWorldPosition(new vec3(p.x, eye.y - below, p.z));
    const each = Array.from(this.surfaces.entries()).map(([name, b]) => `${name}: ${b.toFixed(1)}`);
    print(`[floor] ${below.toFixed(1)} cm below the eyes (${each.join(", ")})`);
  }

  // --- Building ---------------------------------------------------------------------------------------------------

  private child(name: string, parent: SceneObject): SceneObject {
    const o = global.scene.createSceneObject(name);
    o.setParent(parent);
    return o;
  }

  /** Adds light, ignores depth: shows through the floor. */
  private glowMaterial(twoSided: boolean): Material {
    const m = this.vertexColor.clone();
    m.mainPass.blendMode = BlendMode.Add;
    m.mainPass.depthTest = false;
    m.mainPass.depthWrite = false;
    m.mainPass.twoSided = twoSided;
    return m;
  }

  private buildBelow(flat: Material): void {
    const lines = this.glowMaterial(false);
    const below = this.child("Room Below", this.root);
    this.room = drawRoom();
    this.room.build("Bedroom", below, lines);
    this.sleeping = drawSleeping();
    this.sleeping.build("Girl Asleep", below, lines);
    this.sitting = drawSitting();
    this.sitting.build("Girl Awake", below, lines);
    this.glow = new GlowDisc();
    this.glowTransform = this.glow.build("Lamp Glow", below, flat).getTransform();
    this.glowTransform.setLocalPosition(new vec3(LAMP[0], LAMP[1], LAMP[2]));
    this.glowTransform.setLocalScale(vec3.one().uniformScale(GLOW_RADIUS));

    const waves = this.child("Sound Rings", this.root);
    for (let i = 0; i < MAX_SOUNDS * 2; i++) {
      const mesh = new RingMesh(rgb("#7fdcff"));
      this.rings.push({ mesh, transform: mesh.build("Ring " + i, waves, flat).getTransform() });
    }
  }

  /** 18 cm long. Its origin is where the wheels touch the floor. */
  private buildToy(): void {
    this.toyObject = this.child("Toy Car", this.root);
    this.toy = this.toyObject.getTransform();
    const car = new SolidMesh();
    car.box(18, 6, 9, 0, 6, 0, rgb("#e0634a"));
    car.box(9, 5, 8, -1, 11, 0, rgb("#e8c07a"));
    for (const x of [-5.5, 5.5]) for (const z of [-5, 5]) car.wheel(3, 2, x, 3, z, rgb("#8f8a86"));
    car.build(this.toyObject, this.vertexColor.clone());
    this.car = car;

    const collider = this.toyObject.createComponent("Physics.ColliderComponent") as ColliderComponent;
    const box = Shape.createBoxShape();
    box.size = new vec3(24, 28, 18); // a little larger than the car, so it is easy to aim at
    collider.shape = box;
    collider.fitVisual = false;

    const aim = this.toyObject.createComponent(Interactable.getTypeName()) as Interactable;
    aim.onHoverEnter.add(() => (this.toyHovered = true));
    aim.onHoverExit.add(() => (this.toyHovered = false));
    const grab = this.toyObject.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation;
    grab.setCanRotate(false);
    grab.setCanScale(false);
    grab.onManipulationStart.add(() => {
      this.fall = null;
      this.toyHeld = true;
      this.story.grab();
    });
    grab.onManipulationEnd.add(() => {
      this.toyHeld = false;
      this.letGo();
    });
    this.toyGrab = grab;
  }

  /** Sound that comes from a place. */
  private speaker(name: string, track: AudioTrackAsset): AudioComponent {
    const audio = this.child(name, this.root).createComponent("Component.AudioComponent") as AudioComponent;
    audio.audioTrack = track;
    const spatial = audio.spatialAudio;
    spatial.enabled = true;
    spatial.positionEffect.enabled = true;
    spatial.distanceEffect.enabled = true;
    spatial.distanceEffect.minDistance = 200;
    spatial.distanceEffect.maxDistance = 1500;
    return audio;
  }

  /** The hush of the night: from everywhere, for as long as the Lens runs. */
  private startNight(): void {
    const audio = this.child("Night Sound", this.root).createComponent("Component.AudioComponent") as AudioComponent;
    audio.audioTrack = this.night;
    audio.volume = NIGHT_VOLUME;
    audio.play(-1);
  }

  // --- What happens -----------------------------------------------------------------------------------------------

  private placeToy(p: vec3): void {
    this.toy.setLocalPosition(p);
    this.toy.setLocalRotation(quat.quatIdentity());
  }

  private letGo(): void {
    if (!this.floorKnown) this.endFloorSearch(this.camera.getWorldPosition());
    this.fall = { from: Math.max(0, this.toy.getLocalPosition().y), t: this.clock };
  }

  private fallToy(now: number): void {
    if (!this.fall) return;
    const { from, t } = this.fall;
    const p = this.toy.getLocalPosition();
    const floor = Math.min(from, this.model.onMat(p.x, p.z) ? 1 : 0);
    const y = from - (GRAVITY / 2) * (now - t) ** 2;
    this.toy.setLocalPosition(new vec3(p.x, Math.max(floor, y), p.z));
    if (y > floor) return;
    this.fall = null;
    if (from - floor <= 1) return;
    this.sound(p.x, p.z, toyStrength(from), now, "toy");
    this.story.impact(now, this.model.onMat(p.x, p.z));
  }

  /** Any sound on the floor. Returns how strong it still is after the mat. */
  private sound(x: number, z: number, strength: number, now: number, kind: Kind): number {
    const s = this.model.hit(x, z, strength, now, kind);
    this.sounds.push({ x, z, t: now, s });
    if (this.sounds.length > MAX_SOUNDS) this.sounds.shift();
    const since = now - this.seenAt;
    if (since >= 4) this.seenAt = now + 0.35;
    else if (since > 0.4) this.seenAt = now - 0.4;
    const speaker = kind === "toy" ? this.toySpeaker : this.footSpeaker;
    speaker.getTransform().setLocalPosition(new vec3(x, 0, z));
    speaker.volume = clamp01(kind === "toy" ? 0.15 + s : 0.2 + s * 2); // the mat lowers s, so it gets quieter with it
    speaker.play(1);
    print(`[sound] ${kind} strength ${s.toFixed(3)} sum ${this.model.sum.toFixed(3)} wakes ${this.model.awakeAt !== null}`);
    return s;
  }

  private onUpdate(): void {
    if (!this.floorKnown) this.searchFloor();
    this.dt = getDeltaTime();
    if (this.testStopAfterImpact > 0 && this.sounds.length > 0)
      this.dt = Math.min(this.dt, Math.max(0, this.sounds[0].t + this.testStopAfterImpact - this.clock));
    this.clock += this.dt;
    const now = this.clock;
    this.mat.update(this.dt);
    this.model.mat = this.mat.object.enabled ? this.mat.spot : null;
    this.model.decay(this.dt);
    this.fallToy(now);
    this.takeSteps(now);
    if (this.model.settle(now)) this.seenAt = -99;

    const awake = this.isAwake(now);
    if (awake && !this.wasAwake) {
      print("[girl] sits up");
      this.girlSpeaker.volume = 0.8;
      this.girlSpeaker.play(1);
    }
    this.wasAwake = awake;
    if (this.story.unseen) this.model.stayAwake(now);
    const next = this.story.update(now, awake, this.onView(awake ? HEAD_AWAKE : BED).seen);
    if (next) this.begin(next);
    if (this.story.says === SAY.end) this.keepFaint(now);
    this.draw(now);
  }

  // --- Drawing ----------------------------------------------------------------------------------------------------

  private isAwake(now: number): boolean {
    return this.model.awakeAt !== null && now >= this.model.awakeAt;
  }

  /** Keeps the sleeping outline at its full, faint light. If it had faded, it comes back softly. */
  private keepFaint(now: number): void {
    const seen = now - this.seenAt;
    if (seen >= 4) this.seenAt = now;
    else if (seen > 3.2) this.seenAt = now - 3.2; // just before it starts to fade
  }

  /** Words about the toy stand behind the toy, wherever it fell. Words during the walks stay where they appeared. */
  private drawWords(eye: vec3): void {
    const say = this.story.says;
    if (say && typeof say.at !== "string") {
      this.wordsAt = say.at;
      if (say === SAY.wokeByToy || say === SAY.still) {
        const toy = this.toy.getLocalPosition();
        this.wordsAt = [say.at[0] + toy.x - TOY_START.x, say.at[1], say.at[2] + toy.z - TOY_START.z];
      }
    } else if (say && say !== this.said) {
      this.wordsAt = this.fromViewer(say.at as "bed" | "ahead", WORDS.far, say === SAY.end ? WORDS.endHigh : WORDS.high);
      print(`[words] ${say.main.replace("\n", " / ")} at ${this.wordsAt.map((v) => v.toFixed(0)).join(", ")}`);
    }
    this.said = say;
    this.words.show(say, this.wordsAt, eye);
  }

  /** Where a spot is from the camera. out: how far off the middle of the view, seen: is it inside. */
  private onView(spot: P3): { q: vec3; out: number; seen: boolean } {
    const at = this.root.getTransform().getWorldPosition().add(new vec3(spot[0], spot[1], spot[2]));
    const q = this.camera.getWorldRotation().invert().multiplyVec3(at.sub(this.camera.getWorldPosition()));
    const hy = Math.tan(this.lens.fov / 2);
    const out = Math.max(Math.abs(q.x) / (hy * this.lens.aspect), Math.abs(q.y) / hy);
    return { q, out, seen: out < -q.z };
  }

  /** If she is awake outside the view, her lamp's glow leaks in from that edge. */
  private drawEdge(): void {
    const { q, out, seen } = this.onView(HEAD_AWAKE);
    if (this.lamp <= 0 || seen) {
      this.edge.hide();
      return;
    }
    const eye = this.camera.getWorldPosition();
    const turn = this.camera.getWorldRotation();
    const k = EDGE.ahead / Math.max(out, 0.001);
    this.edgeTransform.setWorldPosition(eye.add(turn.multiplyVec3(new vec3(q.x * k, q.y * k, -EDGE.ahead))));
    this.edgeTransform.setWorldRotation(turn);
    this.edge.light(() => this.lamp);
  }

  /** A little brighter while a hand aims at it or holds it, but not when it cannot be picked up. */
  private drawToy(): void {
    if (!this.toyObject.enabled) this.toyHovered = this.toyHeld = false;
    const bright = this.story.step !== "mat" && (this.toyHovered || this.toyHeld);
    if (bright === this.toyBright) return;
    this.toyBright = bright;
    this.car.light(bright ? AIMED_AT : 1);
  }

  private draw(now: number): void {
    this.drawToy();
    const awake = this.isAwake(now);
    this.lamp = clamp01(this.lamp + (awake ? this.dt / 0.25 : -this.dt / 0.6));
    const up = awake || this.lamp > 0; // she lies down again once the lamp has faded
    this.sounds = this.sounds.filter((s) => now - s.t < SOUND_LIFE);

    const seen = now - this.seenAt;
    const faint =
      seen > 0 && seen < 4 ? 0.6 * Math.min(1, seen / 0.4) * Math.min(1, (4 - seen) / 0.8) * (0.9 + 0.1 * Math.sin(now * 1.6)) : 0;
    this.light(this.room, 0.16 * this.lamp, now);
    if (up) this.sleeping.hide();
    else this.light(this.sleeping, faint, now, GIRL_MOST);
    if (up) this.light(this.sitting, awake ? GIRL_MOST : GIRL_MOST * this.lamp, now, GIRL_MOST);
    else this.sitting.hide();

    if (this.lamp > 0) {
      const toEye = this.camera.getWorldPosition().sub(this.glowTransform.getWorldPosition());
      this.glowTransform.setWorldRotation(quat.lookAt(toEye.normalize(), vec3.up()));
      this.glow.light(() => 0.95 * this.lamp);
    } else this.glow.hide();

    this.drawRings(now);
    this.prints.light(awake ? 0.3 : 1);
    this.drawEdge();
    const eye = this.camera.getWorldPosition();
    this.drawWords(eye);
    this.again.update(eye);
  }

  /** Lights lines only where the sound front has already passed. */
  private light(mesh: LineMesh, base: number, now: number, most = 1.25): void {
    if (base <= 0 && this.sounds.length === 0) {
      mesh.hide();
      return;
    }
    mesh.light((x, y, z) => {
      let b = base;
      for (const s of this.sounds) {
        const d = Math.sqrt((x - s.x) ** 2 + y * y + (z - s.z) ** 2);
        const age = now - s.t - d / SOUND_SPEED;
        if (age < 0) continue;
        const front = Math.exp(-age * 7);
        const stay = Math.exp(-Math.max(0, age - 2.2) * 0.9);
        b += s.s * (1 - smoothstep(40 + s.s * 330, 90 + s.s * 620, d)) * (0.62 * stay + 1.1 * front);
      }
      return Math.min(b, most);
    });
  }

  private drawRings(now: number): void {
    for (let i = 0; i < this.rings.length; i++) {
      const { mesh, transform } = this.rings[i];
      const s = this.sounds[i >> 1];
      const second = i % 2 === 1;
      const age = s ? now - s.t - (second ? 0.13 : 0) : -1;
      const radius = age * SOUND_SPEED * 0.55;
      const max = s ? 60 + s.s * 260 : 0;
      if (!s || age < 0 || age > RING_LIFE || radius > max) {
        mesh.hide();
        continue;
      }
      transform.setLocalPosition(new vec3(s.x, 0.6, s.z));
      transform.setLocalScale(vec3.one().uniformScale(radius + 2));
      const b = (1 - radius / max) * (second ? 0.45 : 1) * Math.min(1, 0.35 + s.s);
      mesh.light(() => b);
    }
  }
}
