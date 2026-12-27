// The line drawings below the floor. Coordinates are the design prototype's: cm, real floor at y 0, forward -z.
import { LineMesh, P3, rgb } from "./LineMesh";

const WARM = rgb("#ffe2b4");
const FLOORBOARD = rgb("#6b5c48");
const GIRL = rgb("#ffc46b");

const FY = -255; // floor of the room below
const BX = -10; // bed center
const BZ = -240;
const BY = FY + 34; // top of the mattress
export const BED: P3 = [BX, BY, BZ];
const LX = BX - 128; // bedside lamp
const LZ = BZ - 34;
export const LAMP: P3 = [LX, FY + 70, LZ];
export const HEAD_AWAKE: P3 = [BX - 62, FY + 90, BZ];

export function drawRoom(): LineMesh {
  const m = new LineMesh(WARM);
  m.poly([[-220, FY, -405], [180, FY, -405], [180, FY, -75], [-220, FY, -75], [-220, FY, -405]], 0.7);
  for (const x of [-220, 180]) m.seg([x, FY, -405], [x, FY + 70, -405], 0.7);
  for (let x = -170; x <= 130; x += 50) m.seg([x, FY, -405], [x, FY, -75], 0.45, FLOORBOARD);
  // bed, headboard, pillow
  m.wire(BX, FY + 22, BZ, 196, 12, 104, 0.95);
  for (const a of [-96, 96]) for (const b of [-50, 50]) m.seg([BX + a, FY, BZ + b], [BX + a, FY + 22, BZ + b], 0.95);
  const h = BX - 98;
  m.poly([[h, FY + 22, BZ - 52], [h, FY + 82, BZ - 52], [h, FY + 82, BZ + 52], [h, FY + 22, BZ + 52]], 0.95);
  m.wire(BX - 84, FY + 34, BZ, 30, 8, 54, 0.7);
  // bedside table, wardrobe
  m.wire(LX, FY, LZ, 40, 42, 40, 0.8);
  m.wire(120, FY, -380, 90, 120, 30, 0.7);
  m.seg([75, FY + 60, -365], [165, FY + 60, -365], 0.7);
  // lamp
  m.seg([LX, FY + 42, LZ], [LX, FY + 62, LZ], 1);
  m.loop(LX, FY + 62, LZ, 13, 0, 13, "y", 0.9);
  m.loop(LX, FY + 80, LZ, 8, 0, 8, "y", 0.9);
  for (const [c, s] of [[1, 0], [0, 1], [-1, 0], [0, -1]])
    m.seg([LX + 13 * c, FY + 62, LZ + 13 * s], [LX + 8 * c, FY + 80, LZ + 8 * s], 0.8);
  return m;
}

export function drawSleeping(): LineMesh {
  const m = new LineMesh(GIRL);
  m.loop(BX - 78, BY + 14, BZ, 11, 10, 10, "y", 1.2);
  m.loop(BX - 78, BY + 14, BZ, 11, 10, 10, "z", 0.8);
  m.curve([[BX - 88, BY + 16, BZ - 8], [BX - 94, BY + 15, BZ], [BX - 88, BY + 14, BZ + 9]], 1.1);
  const body: P3[] = [[-58, 20, 24], [-36, 24, 27], [-12, 22, 28], [12, 20, 26], [36, 17, 22], [54, 12, 16]];
  for (const [x, h, d] of body)
    m.curve(
      [
        [BX + x, BY, BZ - d - 8],
        [BX + x, BY + h * 0.75, BZ - d * 0.6],
        [BX + x, BY + h, BZ],
        [BX + x, BY + h * 0.75, BZ + d * 0.6],
        [BX + x, BY, BZ + d + 8],
      ],
      0.95,
    );
  for (const k of [-1, 0, 1])
    m.curve(body.map(([x, h, d]): P3 => [BX + x, BY + (k ? h * 0.72 : h), BZ + k * d * 0.62]), 0.95);
  for (const k of [-1, 1])
    m.curve([...body.map(([x, , d]): P3 => [BX + x, BY, BZ + k * (d + 8)]), [BX + 66, BY, BZ]], 0.95);
  return m;
}

export function drawSitting(): LineMesh {
  const m = new LineMesh(GIRL);
  const x = BX - 62;
  m.loop(x, BY + 64, BZ, 11, 12, 11, "y", 1.3);
  m.loop(x, BY + 64, BZ, 11, 12, 11, "z", 1.2);
  m.loop(x, BY + 64, BZ, 11, 12, 11, "x", 1.2);
  for (const k of [-1, 1]) {
    m.curve([[x - 3, BY + 76, BZ + k * 11], [x - 12, BY + 66, BZ + k * 12], [x - 13, BY + 48, BZ + k * 11]], 1.1);
    m.curve(
      [[x, BY + 51, BZ + k * 4], [x - 1, BY + 46, BZ + k * 15], [x - 4, BY + 24, BZ + k * 17], [x - 4, BY, BZ + k * 20]],
      1.2,
    );
    m.curve([[x, BY + 45, BZ + k * 15], [x + 16, BY + 27, BZ + k * 22], [x + 30, BY + 20, BZ + k * 9]], 1.2);
    m.curve(
      [
        [x + 4, BY + 16, BZ + k * 20],
        [x + 34, BY + 18, BZ + k * 17],
        [x + 66, BY + 13, BZ + k * 14],
        [x + 92, BY, BZ + k * 12],
      ],
      1.1,
    );
  }
  for (const q of [26, 52, 76])
    m.curve([[x + q, BY, BZ - 24], [x + q, BY + 17, BZ - 8], [x + q, BY + 17, BZ + 8], [x + q, BY, BZ + 24]], 0.95);
  return m;
}
