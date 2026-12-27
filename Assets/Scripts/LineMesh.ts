// Glowing line drawings as real 3D tubes. Every point along a line has its own brightness, set from the CPU.
export type P3 = [number, number, number];

const SIDES = 6;
const FLOATS = 7; // position 3, color 4
const MAX_STEP = 16; // cm between two brightness points on a straight line

const LAYOUT = [
  { name: "position", components: 3 },
  { name: "color", components: 4 },
];

export const rgb = (hex: string): P3 => [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255) as P3;

const newBuilder = (): MeshBuilder => {
  const b = new MeshBuilder(LAYOUT);
  b.topology = MeshTopology.Triangles;
  b.indexType = MeshIndexType.UInt16;
  return b;
};

/** A mesh whose vertices come in groups. Each group is one color times one brightness. */
export class GlowMesh {
  protected data: number[] = [];
  protected indices: number[] = [];
  protected centers: P3[] = [];
  protected colors: P3[] = [];
  protected sizes: number[] = [];
  private buffer!: Float32Array;
  private builder!: MeshBuilder;
  private visual!: RenderMeshVisual;

  protected group(center: P3, color: P3, points: P3[]): number {
    const first = this.data.length / FLOATS;
    this.centers.push(center);
    this.colors.push(color);
    this.sizes.push(points.length);
    for (const p of points) this.data.push(p[0], p[1], p[2], 0, 0, 0, 1);
    return first;
  }

  build(name: string, parent: SceneObject, material: Material): SceneObject {
    const object = global.scene.createSceneObject(name);
    object.setParent(parent);
    this.buffer = new Float32Array(this.data);
    this.builder = newBuilder();
    this.builder.appendVerticesInterleavedFromTypedArray(this.buffer, this.buffer.length);
    this.builder.appendIndices(this.indices);
    this.builder.updateMesh();
    this.visual = object.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    this.visual.mesh = this.builder.getMesh();
    this.visual.mainMaterial = material;
    this.visual.enabled = false;
    return object;
  }

  /** Brightness for each group from its position and number. When everything is dark, nothing is drawn at all. */
  light(at: (x: number, y: number, z: number, group: number) => number): void {
    const buffer = this.buffer;
    let o = 3;
    let any = false;
    for (let g = 0; g < this.centers.length; g++) {
      const c = this.centers[g];
      const col = this.colors[g];
      const b = at(c[0], c[1], c[2], g);
      if (b > 0.004) any = true;
      for (let i = 0; i < this.sizes[g]; i++, o += FLOATS) {
        buffer[o] = col[0] * b;
        buffer[o + 1] = col[1] * b;
        buffer[o + 2] = col[2] * b;
      }
    }
    this.visual.enabled = any;
    if (!any) return;
    this.builder.eraseVertices(0, this.builder.getVerticesCount());
    this.builder.appendVerticesInterleavedFromTypedArray(buffer, buffer.length);
    this.builder.updateMesh();
  }

  hide(): void {
    this.visual.enabled = false;
  }
}

/** Lines given as coordinates, with the same helpers as the design prototype. */
export class LineMesh extends GlowMesh {
  constructor(private color: P3) {
    super();
  }

  private tube(points: P3[], radius: number, color: P3): void {
    let n = vec3.zero();
    let before = -1;
    for (let i = 0; i < points.length; i++) {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(points.length - 1, i + 1)];
      const t = new vec3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i === 0) n = Math.abs(t.y) > 0.9 ? vec3.right() : vec3.up();
      n = n.sub(t.uniformScale(n.dot(t))).normalize(); // carried along the line, so the tube never twists
      const s = t.cross(n);
      const p = points[i];
      const circle: P3[] = [];
      for (let j = 0; j < SIDES; j++) {
        const c = Math.cos((j / SIDES) * Math.PI * 2) * radius;
        const d = Math.sin((j / SIDES) * Math.PI * 2) * radius;
        circle.push([p[0] + n.x * c + s.x * d, p[1] + n.y * c + s.y * d, p[2] + n.z * c + s.z * d]);
      }
      const now = this.group(p, color, circle);
      if (before >= 0)
        for (let j = 0; j < SIDES; j++) {
          const k = (j + 1) % SIDES;
          this.indices.push(before + j, before + k, now + j, before + k, now + k, now + j);
        }
      before = now;
    }
  }

  seg(a: P3, b: P3, radius = 0.75, color = this.color): void {
    const length = Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
    const steps = Math.max(1, Math.ceil(length / MAX_STEP));
    const points: P3[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      points.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]);
    }
    this.tube(points, radius, color);
  }

  poly(p: P3[], radius: number): void {
    for (let i = 1; i < p.length; i++) this.seg(p[i - 1], p[i], radius);
  }

  /** Box edges. y is the bottom. */
  wire(x: number, y: number, z: number, w: number, h: number, d: number, radius: number): void {
    const X = [x - w / 2, x + w / 2];
    const Y = [y, y + h];
    const Z = [z - d / 2, z + d / 2];
    for (const a of X) for (const b of Y) this.seg([a, b, Z[0]], [a, b, Z[1]], radius);
    for (const a of X) for (const b of Z) this.seg([a, Y[0], b], [a, Y[1], b], radius);
    for (const a of Y) for (const b of Z) this.seg([X[0], a, b], [X[1], a, b], radius);
  }

  /** Smooth line through the points (Catmull-Rom). */
  curve(p: P3[], radius = 0.8): void {
    const steps = Math.max(1, Math.ceil(24 / (p.length - 1)));
    const at = (i: number): P3 => p[Math.min(p.length - 1, Math.max(0, i))];
    const points: P3[] = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        points.push(
          [0, 1, 2].map(
            (k) =>
              0.5 *
              (2 * b[k] +
                (c[k] - a[k]) * u +
                (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u +
                (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u),
          ) as P3,
        );
      }
    }
    this.tube(points, radius, this.color);
  }

  /** Ellipse lying flat (y), or standing up and facing z or x. */
  loop(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, axis: "x" | "y" | "z", r = 1): void {
    const p: P3[] = [];
    for (let i = 0; i <= 28; i++) {
      const c = Math.cos((i / 28) * Math.PI * 2);
      const s = Math.sin((i / 28) * Math.PI * 2);
      if (axis === "y") p.push([cx + rx * c, cy, cz + rz * s]);
      else if (axis === "z") p.push([cx + rx * c, cy + ry * s, cz]);
      else p.push([cx, cy + ry * s, cz + rz * c]);
    }
    this.curve(p, r);
  }
}

/** Flat ring of radius 1 on the floor. */
export class RingMesh extends GlowMesh {
  constructor(color: P3, inner = 0.955, parts = 96) {
    super();
    for (let i = 0; i <= parts; i++) {
      const c = Math.cos((i / parts) * Math.PI * 2);
      const s = Math.sin((i / parts) * Math.PI * 2);
      const v = this.group([c, 0, s], color, [
        [c * inner, 0, s * inner],
        [c, 0, s],
      ]);
      if (i > 0) this.indices.push(v - 2, v, v - 1, v - 1, v, v + 1);
    }
  }
}

/** Points around a rounded rectangle centered on 0, in its own plane. */
const roundRect = (w: number, h: number, radius: number): [number, number][] => {
  const PARTS = 8; // per corner
  const p: [number, number][] = [];
  for (let c = 0; c < 4; c++)
    for (let i = 0; i <= PARTS; i++) {
      const a = ((c + i / PARTS) * Math.PI) / 2;
      const x = (c === 0 || c === 3 ? 1 : -1) * (w / 2 - radius);
      const y = (c < 2 ? 1 : -1) * (h / 2 - radius);
      p.push([x + Math.cos(a) * radius, y + Math.sin(a) * radius]);
    }
  return p;
};

/** The surface of a rounded rectangle, facing +z. */
export class RoundRectFill extends GlowMesh {
  constructor(w: number, h: number, radius: number, color: P3) {
    super();
    const edge = roundRect(w, h, radius).map(([x, y]): P3 => [x, y, 0]);
    this.group([0, 0, 0], color, [[0, 0, 0], ...edge]);
    for (let i = 0; i < edge.length; i++) this.indices.push(0, 1 + i, 1 + ((i + 1) % edge.length));
  }
}

/** The border of a rounded rectangle (group 0), and straight lines inside it: [x1, y1, x2, y2]. */
export class RoundRectLines extends GlowMesh {
  constructor(w: number, h: number, radius: number, width: number, color: P3, inside: number[][] = [], insideColor = color, insideWidth = 0.5) {
    super();
    const outer = roundRect(w, h, radius);
    const inner = roundRect(w - width * 2, h - width * 2, radius - width);
    const points: P3[] = [];
    outer.forEach(([x, y], i) => points.push([x, y, 0], [inner[i][0], inner[i][1], 0]));
    this.group([0, 0, 0], color, points);
    for (let i = 0; i < outer.length; i++) {
      const a = i * 2;
      const b = ((i + 1) % outer.length) * 2;
      this.indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
    for (const [x1, y1, x2, y2] of inside) {
      const upright = x1 === x2;
      const dx = upright ? insideWidth / 2 : 0;
      const dy = upright ? 0 : insideWidth / 2;
      const v = this.group([0, 0, 0], insideColor, [
        [x1 - dx, y1 - dy, 0],
        [x1 + dx, y1 + dy, 0],
        [x2 - dx, y2 - dy, 0],
        [x2 + dx, y2 + dy, 0],
      ]);
      this.indices.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
  }
}

/** Round soft glow of radius 1, facing +z. Same color stops as the prototype's glow picture. */
export class GlowDisc extends GlowMesh {
  constructor() {
    super();
    const RINGS = 20;
    const PARTS = 36;
    const mix = (a: P3, b: P3, u: number): P3 => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u) as P3;
    const middle: P3 = [1, 0.77, 0.43];
    const near: P3 = [0.42, 0.28, 0.132];
    const none: P3 = [0, 0, 0];
    for (let i = 0; i <= RINGS; i++) {
      const u = i / RINGS;
      const color = u < 0.25 ? mix(middle, near, u / 0.25) : mix(near, none, (u - 0.25) / 0.75);
      const points: P3[] = [];
      for (let j = 0; j < PARTS; j++) {
        const a = (j / PARTS) * Math.PI * 2;
        points.push([Math.cos(a) * u, Math.sin(a) * u, 0]);
      }
      const v = this.group([0, 0, 0], color, points);
      if (i === 0) continue;
      for (let j = 0; j < PARTS; j++) {
        const k = (j + 1) % PARTS;
        this.indices.push(v - PARTS + j, v + j, v + k, v - PARTS + j, v + k, v - PARTS + k);
      }
    }
  }
}

/** Solid mesh with one flat color per face. */
export class SolidMesh {
  private data: number[] = [];
  private indices: number[] = [];
  private builder!: MeshBuilder;

  private face(points: P3[], out: P3, color: P3): void {
    const shade = 0.78 + 0.22 * out[1] + 0.08 * out[2]; // bright from above, no real light needed
    const first = this.data.length / FLOATS;
    for (const p of points) this.data.push(p[0], p[1], p[2], color[0] * shade, color[1] * shade, color[2] * shade, 1);
    const [a, b, c] = points.slice(0, 3).map((p) => new vec3(p[0], p[1], p[2]));
    const flip = b.sub(a).cross(c.sub(a)).dot(new vec3(out[0], out[1], out[2])) < 0;
    for (let i = 1; i < points.length - 1; i++)
      this.indices.push(first, first + (flip ? i + 1 : i), first + (flip ? i : i + 1));
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: P3): void {
    const half = [w / 2, h / 2, d / 2];
    for (let axis = 0; axis < 3; axis++)
      for (const side of [-1, 1]) {
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => {
          const c: P3 = [x, y, z];
          c[axis] += side * half[axis];
          c[u] += p * half[u];
          c[v] += q * half[v];
          return c;
        });
        const out: P3 = [0, 0, 0];
        out[axis] = side;
        this.face(corners, out, color);
      }
  }

  /** Cylinder lying along z. */
  wheel(radius: number, width: number, x: number, y: number, z: number, color: P3): void {
    const PARTS = 18;
    const at = (i: number, side: number): P3 => {
      const a = (i / PARTS) * Math.PI * 2;
      return [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + (side * width) / 2];
    };
    for (const side of [-1, 1]) this.face(Array.from({ length: PARTS }, (_, i) => at(i, side)), [0, 0, side], color);
    for (let i = 0; i < PARTS; i++) {
      const a = ((i + 0.5) / PARTS) * Math.PI * 2;
      this.face([at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)], [Math.cos(a), Math.sin(a), 0], color);
    }
  }

  build(object: SceneObject, material: Material): void {
    const builder = newBuilder();
    builder.appendVerticesInterleaved(this.data);
    builder.appendIndices(this.indices);
    builder.updateMesh();
    const visual = object.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    visual.mesh = builder.getMesh();
    visual.mainMaterial = material;
    this.builder = builder;
  }

  /** Every color times this. 1 is how it was built. */
  light(level: number): void {
    this.builder.eraseVertices(0, this.builder.getVerticesCount());
    this.builder.appendVerticesInterleaved(this.data.map((v, i) => (i % FLOATS > 2 && i % FLOATS < 6 ? v * level : v)));
    this.builder.updateMesh();
  }
}
