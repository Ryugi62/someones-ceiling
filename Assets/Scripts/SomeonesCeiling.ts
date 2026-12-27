// Someone's Ceiling. Drop a toy on your floor and see who is under it.
// Everything hangs under one root whose origin is the real floor: cm, y up, forward -z.
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation";
import { GlowDisc, LineMesh, RingMesh, rgb, SolidMesh } from "./LineMesh";
import { drawRoom, drawSitting, drawSleeping, LAMP } from "./RoomBelow";
import { Kind, SleepModel, toyStrength } from "./SleepModel";

const EYE_HEIGHT = 160; // used when the floor cannot be measured
const FLOOR_SEARCH = 1; // seconds to compare surfaces after the first one is seen
const GRAVITY = 981;
const TOY_START = new vec3(0, 45, -215);
const SOUND_SPEED = 620; // cm per second
const MAX_SOUNDS = 10;
const SOUND_LIFE = 7; // after this a sound no longer lights anything
const RING_LIFE = 1.6;
const GLOW_RADIUS = 165;
const GIRL_MOST = 0.8; // light adds to the floor behind it: any brighter and red is full, so she turns yellow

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
  @hint("For tests: seconds after start to call drop(). 0 = off")
  testDropAfter: number = 0;

  @input
  @hint("For tests: stop time this many seconds after the first impact. 0 = off")
  testStopAfterImpact: number = 0;

  private camera!: Transform;
  private root!: SceneObject;
  private toy!: Transform;
  private toyObject!: SceneObject;
  private impact!: Transform;
  private audio!: AudioComponent;
  private room!: LineMesh;
  private sleeping!: LineMesh;
  private sitting!: LineMesh;
  private glow!: GlowDisc;
  private glowTransform!: Transform;
  private rings: { mesh: RingMesh; transform: Transform }[] = [];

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
    if (!cameraObject.getComponent("Component.AudioListenerComponent"))
      cameraObject.createComponent("Component.AudioListenerComponent");

    this.root = this.child("Floor Root", this.sceneObject);
    const eye = this.camera.getWorldPosition();
    this.root.getTransform().setWorldPosition(new vec3(eye.x, eye.y - EYE_HEIGHT, eye.z));
    this.startFloorSearch();

    this.buildBelow();
    this.buildToy();
    this.buildSound();
    this.reset();

    if (this.testDropAfter > 0) {
      const timer = this.createEvent("DelayedCallbackEvent");
      timer.bind(() => this.drop());
      timer.reset(this.testDropAfter);
    }
  }

  // --- Test hooks -------------------------------------------------------------------------------------------------

  /** Lets go of the toy from its start height. */
  drop(): void {
    this.placeToy(TOY_START);
    this.letGo();
  }

  /** Back to the start: toy in the air, nobody woken, nothing drawn below. */
  reset(): void {
    this.fall = null;
    this.sounds = [];
    this.model.reset();
    this.seenAt = -99;
    this.lamp = 0;
    this.placeToy(TOY_START);
    this.dt = 0;
    this.draw(this.clock);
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

  private buildBelow(): void {
    const lines = this.glowMaterial(false);
    const flat = this.glowMaterial(true);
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

    const collider = this.toyObject.createComponent("Physics.ColliderComponent") as ColliderComponent;
    const box = Shape.createBoxShape();
    box.size = new vec3(24, 28, 18); // a little larger than the car, so it is easy to aim at
    collider.shape = box;
    collider.fitVisual = false;

    this.toyObject.createComponent(Interactable.getTypeName());
    const grab = this.toyObject.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation;
    grab.setCanRotate(false);
    grab.setCanScale(false);
    grab.onManipulationStart.add(() => (this.fall = null));
    grab.onManipulationEnd.add(() => this.letGo());
  }

  private buildSound(): void {
    const o = this.child("Impact Sound", this.root);
    this.impact = o.getTransform();
    this.audio = o.createComponent("Component.AudioComponent") as AudioComponent;
    this.audio.audioTrack = this.thud;
    const spatial = this.audio.spatialAudio;
    spatial.enabled = true;
    spatial.positionEffect.enabled = true;
    spatial.distanceEffect.enabled = true;
    spatial.distanceEffect.minDistance = 200;
    spatial.distanceEffect.maxDistance = 1500;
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
    if (from - floor > 1) this.sound(p.x, p.z, toyStrength(from), now, "toy");
  }

  /** Any sound on the floor: toy now, footsteps later. */
  private sound(x: number, z: number, strength: number, now: number, kind: Kind): void {
    const s = this.model.hit(x, z, strength, now, kind);
    this.sounds.push({ x, z, t: now, s });
    if (this.sounds.length > MAX_SOUNDS) this.sounds.shift();
    const since = now - this.seenAt;
    if (since >= 4) this.seenAt = now + 0.35;
    else if (since > 0.4) this.seenAt = now - 0.4;
    this.impact.setLocalPosition(new vec3(x, 0, z));
    this.audio.volume = clamp01(0.15 + s); // the mat lowers s, so the thud gets quieter with it
    this.audio.play(1);
    print(`[sound] ${kind} strength ${s.toFixed(2)} sum ${this.model.sum.toFixed(2)} wakes ${this.model.awakeAt !== null}`);
  }

  private onUpdate(): void {
    if (!this.floorKnown) this.searchFloor();
    this.dt = getDeltaTime();
    if (this.testStopAfterImpact > 0 && this.sounds.length > 0)
      this.dt = Math.min(this.dt, Math.max(0, this.sounds[0].t + this.testStopAfterImpact - this.clock));
    this.clock += this.dt;
    const now = this.clock;
    this.model.decay(this.dt);
    this.fallToy(now);
    if (this.model.settle(now)) this.seenAt = -99;
    this.draw(now);
  }

  // --- Drawing ----------------------------------------------------------------------------------------------------

  private draw(now: number): void {
    const awake = this.model.awakeAt !== null && now >= this.model.awakeAt;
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
