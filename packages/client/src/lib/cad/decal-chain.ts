/**
 * Decal chain-faces continuation (Fusion parity §10,
 * .agents/notes/requirements/fusion360.md "Decal: image placed on
 * face, scale/position/opacity, chain faces"). Pure: a decal whose
 * `chainFaces` flag is set continues across adjacent faces instead of
 * floating as one plane (the single-plane quad in render.ts).
 *
 * Model: the caller supplies the ordered chain of planar faces the
 * decal crosses, unfolded into a strip. Each face occupies
 * `widthMm` along the chain coordinate `s` (cumulative, in chain
 * order) and optionally a `v` interval across the chain; `origin` is
 * the face point at (s = face start, v = 0), `tangent` the unit
 * direction of increasing s on that face, `bitangent` the unit
 * direction of increasing v, and `normal` the outward unit normal
 * (= tangent × bitangent). The decal is a rotated rectangle in
 * (s, v) space; it is clipped against every face strip
 * (Sutherland–Hodgman), and each surviving piece comes back as a
 * polygon with decal UVs and world points lifted `surfaceOffsetMm`
 * along the face normal, ready to render as a textured fan per face.
 * Area the chain does not cover (past either end, or outside a
 * face's v interval) is reported, never silently dropped.
 */

export type DecalVec3 = [number, number, number];

export interface DecalChainFace {
  id: string;
  /** Extent along the chain (s), mm. */
  widthMm: number;
  /** Across-chain (v) interval on this face; omit for unbounded. */
  vMinMm?: number | undefined;
  vMaxMm?: number | undefined;
  /** World point at (s = this face's chain start, v = 0). */
  origin: DecalVec3;
  /** Unit direction of increasing s on this face. */
  tangent: DecalVec3;
  /** Unit direction of increasing v on this face. */
  bitangent: DecalVec3;
  /** Outward unit normal; must equal tangent × bitangent. */
  normal: DecalVec3;
}

export interface DecalChainInput {
  faces: readonly DecalChainFace[];
  /** Decal width along its local x axis, mm. */
  widthMm: number;
  /** Decal height along its local y axis, mm. */
  heightMm: number;
  /** Decal centre in chain coordinates, mm. */
  centreSMm: number;
  centreVMm?: number | undefined;
  /** In-plane rotation of the decal in (s, v) space, degrees. */
  rotationDeg?: number | undefined;
  opacity?: number | undefined;
  /** Lift along each face normal, mm. Default 0.05 (render.ts quad). */
  surfaceOffsetMm?: number | undefined;
}

export interface DecalChainVertex {
  sMm: number;
  vMm: number;
  /** Decal UV: u left→right, v top→bottom (render.ts convention). */
  u: number;
  v: number;
  point: DecalVec3;
}

export interface DecalChainSegment {
  faceId: string;
  polygon: DecalChainVertex[];
  areaMm2: number;
  fractionOfDecal: number;
  sRangeMm: [number, number];
  vRangeMm: [number, number];
}

export interface DecalChainResult {
  segments: DecalChainSegment[];
  chainLengthMm: number;
  decalAreaMm2: number;
  coveredAreaMm2: number;
  coveredFraction: number;
  uncoveredFraction: number;
  fullyCovered: boolean;
  opacity: number;
}

const EPS = 1e-9;
const AXIS_TOL = 1e-3;
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const dot = (a: DecalVec3, b: DecalVec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: DecalVec3, b: DecalVec3): DecalVec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: DecalVec3) => Math.hypot(a[0], a[1], a[2]);

function finite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`decal chain: ${label} must be finite`);
  return value;
}

function unitAxis(axis: DecalVec3, label: string): DecalVec3 {
  axis.forEach((component, i) => {
    finite(component, `${label}[${i}]`);
  });
  const magnitude = len(axis);
  if (Math.abs(magnitude - 1) > AXIS_TOL) {
    throw new Error(`decal chain: ${label} must be a unit vector (length ${magnitude})`);
  }
  return [axis[0] / magnitude, axis[1] / magnitude, axis[2] / magnitude];
}

/**
 * Build a chain face from a face normal and the direction the chain
 * travels across it: tangent is the hint projected into the face
 * plane, bitangent = normal × tangent, so tangent × bitangent =
 * normal by construction.
 */
export function decalChainFaceFromNormal(input: {
  id: string;
  widthMm: number;
  heightMm?: number | undefined;
  origin: DecalVec3;
  normal: DecalVec3;
  chainDirection: DecalVec3;
}): DecalChainFace {
  const normal = unitAxis(input.normal, `face ${input.id} normal`);
  input.chainDirection.forEach((component, i) => {
    finite(component, `face ${input.id} chainDirection[${i}]`);
  });
  const along = dot(input.chainDirection, normal);
  const projected: DecalVec3 = [
    input.chainDirection[0] - along * normal[0],
    input.chainDirection[1] - along * normal[1],
    input.chainDirection[2] - along * normal[2],
  ];
  const magnitude = len(projected);
  if (magnitude < EPS) {
    throw new Error(`decal chain: face ${input.id} chainDirection is parallel to its normal`);
  }
  const tangent: DecalVec3 = [
    projected[0] / magnitude,
    projected[1] / magnitude,
    projected[2] / magnitude,
  ];
  const face: DecalChainFace = {
    id: input.id,
    widthMm: input.widthMm,
    origin: input.origin,
    tangent,
    bitangent: cross(normal, tangent),
    normal,
  };
  if (input.heightMm !== undefined) {
    finite(input.heightMm, `face ${input.id} heightMm`);
    if (!(input.heightMm > 0)) {
      throw new Error(`decal chain: face ${input.id} heightMm must be positive`);
    }
    face.vMinMm = -input.heightMm / 2;
    face.vMaxMm = input.heightMm / 2;
  }
  return face;
}

type Sv = [number, number];

/** Sutherland–Hodgman clip against one half-plane a·s + b·v ≤ c. */
function clipHalfPlane(polygon: Sv[], a: number, b: number, c: number): Sv[] {
  const out: Sv[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const current = polygon[i] as Sv;
    const previous = polygon[(i + polygon.length - 1) % polygon.length] as Sv;
    const currentDist = c - (a * current[0] + b * current[1]);
    const previousDist = c - (a * previous[0] + b * previous[1]);
    const currentIn = currentDist >= -EPS;
    const previousIn = previousDist >= -EPS;
    if (currentIn !== previousIn) {
      const t = previousDist / (previousDist - currentDist);
      out.push([
        previous[0] + (current[0] - previous[0]) * t,
        previous[1] + (current[1] - previous[1]) * t,
      ]);
    }
    if (currentIn) out.push(current);
  }
  return out;
}

function polygonArea(polygon: Sv[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i] as Sv;
    const [x2, y2] = polygon[(i + 1) % polygon.length] as Sv;
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

/** Split a decal across its face chain; see the module contract. */
export function splitDecalAcrossChain(input: DecalChainInput): DecalChainResult {
  if (input.faces.length === 0) throw new Error('decal chain: at least one face is required');
  const widthMm = finite(input.widthMm, 'widthMm');
  const heightMm = finite(input.heightMm, 'heightMm');
  if (!(widthMm > 0) || !(heightMm > 0)) {
    throw new Error('decal chain: widthMm and heightMm must be positive');
  }
  const centreS = finite(input.centreSMm, 'centreSMm');
  const centreV = finite(input.centreVMm ?? 0, 'centreVMm');
  const rotationDeg = finite(input.rotationDeg ?? 0, 'rotationDeg');
  const opacity = finite(input.opacity ?? 1, 'opacity');
  if (opacity < 0 || opacity > 1) throw new Error('decal chain: opacity must be within 0..1');
  const offset = finite(input.surfaceOffsetMm ?? 0.05, 'surfaceOffsetMm');
  if (offset < 0) throw new Error('decal chain: surfaceOffsetMm must not be negative');

  const seen = new Set<string>();
  const faces = input.faces.map((face) => {
    if (!face.id) throw new Error('decal chain: every face needs an id');
    if (seen.has(face.id)) throw new Error(`decal chain: duplicate face id ${face.id}`);
    seen.add(face.id);
    finite(face.widthMm, `face ${face.id} widthMm`);
    if (!(face.widthMm > 0)) {
      throw new Error(`decal chain: face ${face.id} widthMm must be positive`);
    }
    const vMin =
      face.vMinMm === undefined ? -Infinity : finite(face.vMinMm, `face ${face.id} vMinMm`);
    const vMax =
      face.vMaxMm === undefined ? Infinity : finite(face.vMaxMm, `face ${face.id} vMaxMm`);
    if (!(vMax > vMin)) throw new Error(`decal chain: face ${face.id} v interval is empty`);
    face.origin.forEach((component, i) => {
      finite(component, `face ${face.id} origin[${i}]`);
    });
    const tangent = unitAxis(face.tangent, `face ${face.id} tangent`);
    const bitangent = unitAxis(face.bitangent, `face ${face.id} bitangent`);
    const normal = unitAxis(face.normal, `face ${face.id} normal`);
    if (Math.abs(dot(tangent, bitangent)) > AXIS_TOL) {
      throw new Error(`decal chain: face ${face.id} tangent and bitangent are not perpendicular`);
    }
    const expected = cross(tangent, bitangent);
    if (
      len([expected[0] - normal[0], expected[1] - normal[1], expected[2] - normal[2]]) > AXIS_TOL
    ) {
      throw new Error(`decal chain: face ${face.id} normal must equal tangent × bitangent`);
    }
    return { ...face, vMin, vMax, tangent, bitangent, normal };
  });

  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Sv[] = (
    [
      [-widthMm / 2, -heightMm / 2],
      [widthMm / 2, -heightMm / 2],
      [widthMm / 2, heightMm / 2],
      [-widthMm / 2, heightMm / 2],
    ] as Sv[]
  ).map(([x, y]) => [centreS + x * cos - y * sin, centreV + x * sin + y * cos]);

  const decalAreaMm2 = widthMm * heightMm;
  const segments: DecalChainSegment[] = [];
  let chainStart = 0;
  let coveredAreaMm2 = 0;
  for (const face of faces) {
    const chainEnd = chainStart + face.widthMm;
    let polygon = clipHalfPlane(corners, -1, 0, -chainStart);
    polygon = clipHalfPlane(polygon, 1, 0, chainEnd);
    if (Number.isFinite(face.vMin)) polygon = clipHalfPlane(polygon, 0, -1, -face.vMin);
    if (Number.isFinite(face.vMax)) polygon = clipHalfPlane(polygon, 0, 1, face.vMax);
    const area = polygon.length >= 3 ? polygonArea(polygon) : 0;
    if (area > EPS) {
      coveredAreaMm2 += area;
      const vertices = polygon.map(([s, v]): DecalChainVertex => {
        const ds = s - centreS;
        const dv = v - centreV;
        const localX = ds * cos + dv * sin;
        const localY = -ds * sin + dv * cos;
        const alongFace = s - chainStart;
        return {
          sMm: round6(s),
          vMm: round6(v),
          u: round6(localX / widthMm + 0.5),
          v: round6(0.5 - localY / heightMm),
          point: [0, 1, 2].map((axis) =>
            round6(
              (face.origin[axis] as number) +
                (face.tangent[axis] as number) * alongFace +
                (face.bitangent[axis] as number) * v +
                (face.normal[axis] as number) * offset,
            ),
          ) as DecalVec3,
        };
      });
      segments.push({
        faceId: face.id,
        polygon: vertices,
        areaMm2: round6(area),
        fractionOfDecal: round6(area / decalAreaMm2),
        sRangeMm: [
          round6(Math.min(...polygon.map(([s]) => s))),
          round6(Math.max(...polygon.map(([s]) => s))),
        ],
        vRangeMm: [
          round6(Math.min(...polygon.map(([, v]) => v))),
          round6(Math.max(...polygon.map(([, v]) => v))),
        ],
      });
    }
    chainStart = chainEnd;
  }

  const coveredFraction = Math.min(1, coveredAreaMm2 / decalAreaMm2);
  return {
    segments,
    chainLengthMm: round6(chainStart),
    decalAreaMm2: round6(decalAreaMm2),
    coveredAreaMm2: round6(coveredAreaMm2),
    coveredFraction: round6(coveredFraction),
    uncoveredFraction: round6(1 - coveredFraction),
    fullyCovered: coveredFraction >= 1 - 1e-9,
    opacity,
  };
}
