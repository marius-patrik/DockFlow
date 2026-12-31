/**
 * Cut across bend (Fusion parity §7): a cut drawn in the flat state
 * propagates to the folded sheet. The sheet cross-section is a chain
 * along the developed (flat) coordinate `s` — straight legs and bend
 * zones whose flat length is the neutral-axis bend allowance
 * (r + K·t) · angle, matching sheet-metal.ts. Folding walks the
 * chain in the cross-section plane: legs run straight, bend zones
 * wrap the neutral radius, so a flat point (s, y) — y along the bend
 * axis — maps to an exact folded 3D point with its surface normal.
 *
 * A flat cut polygon is subdivided at every tangent line it crosses
 * and inside bend zones at a bounded arc step, then mapped vertex by
 * vertex: the folded boundary therefore follows the bend surface
 * instead of chord-cutting through it. Segments are classified by
 * the zone they lie in, crossed bends are named, and the usual
 * sheet-metal distortion risks (cut wholly inside a bend, edge too
 * close to a tangent line, feature narrower than the thickness) are
 * reported as warnings rather than silently accepted. Invalid input
 * (cut outside the developed length, self-intersecting or degenerate
 * polygon, impossible bend) refuses by name.
 */

export type CadBendChainElement =
  | { kind: 'leg'; length: number }
  | {
      kind: 'bend';
      /** Fold angle in degrees, 0 < angle ≤ 180. */
      angleDeg: number;
      bendRadius: number;
      thickness: number;
      kFactor: number;
      direction: 'up' | 'down';
    };

export interface CadBendZone {
  index: number;
  kind: 'leg' | 'bend';
  /** Developed-coordinate span of this zone. */
  sStart: number;
  sEnd: number;
  /** Cross-section pose at sStart: position and heading (radians). */
  x: number;
  z: number;
  heading: number;
  /** Bend-only geometry (0 on legs). */
  neutralRadius: number;
  bendRadius: number;
  /** Signed fold in radians (+ up, − down; 0 on legs). */
  signedAngle: number;
  thickness: number;
}

export interface CadBendChain {
  zones: CadBendZone[];
  /** Total developed length (sum of legs + allowances). */
  developedLength: number;
  /** Folded cross-section endpoint and final heading (radians). */
  end: { x: number; z: number; heading: number };
}

export interface CadFoldedPoint {
  point: [number, number, number];
  /** Unit surface normal (neutral surface) at the point. */
  normal: [number, number, number];
  zoneIndex: number;
  zoneKind: 'leg' | 'bend';
}

const EPS = 1e-9;

function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new Error(`${name} must be a finite number`);
  return value;
}

/**
 * Build the folded cross-section for a leg/bend chain. The chain
 * starts at the origin heading +x with the sheet normal +z; an 'up'
 * bend folds the following material toward +z, 'down' away from it.
 */
export function buildBendChain(elements: CadBendChainElement[]): CadBendChain {
  if (elements.length === 0) throw new Error('bend chain needs at least one element');
  if (elements.length > 256) throw new Error('bend chain is capped at 256 elements');
  const zones: CadBendZone[] = [];
  let s = 0;
  let x = 0;
  let z = 0;
  let heading = 0;
  elements.forEach((element, index) => {
    if (element.kind === 'leg') {
      const length = finite(element.length, `leg ${index} length`);
      if (length <= 0) throw new Error(`leg ${index} length must be positive`);
      zones.push({
        index,
        kind: 'leg',
        sStart: s,
        sEnd: s + length,
        x,
        z,
        heading,
        neutralRadius: 0,
        bendRadius: 0,
        signedAngle: 0,
        thickness: 0,
      });
      x += length * Math.cos(heading);
      z += length * Math.sin(heading);
      s += length;
      return;
    }
    const angleDeg = finite(element.angleDeg, `bend ${index} angle`);
    const bendRadius = finite(element.bendRadius, `bend ${index} radius`);
    const thickness = finite(element.thickness, `bend ${index} thickness`);
    const kFactor = finite(element.kFactor, `bend ${index} K-factor`);
    if (angleDeg <= 0 || angleDeg > 180) {
      throw new Error(`bend ${index} angle must be in (0, 180] degrees`);
    }
    if (bendRadius <= 0) throw new Error(`bend ${index} radius must be positive`);
    if (thickness <= 0) throw new Error(`bend ${index} thickness must be positive`);
    if (kFactor < 0 || kFactor > 1) throw new Error(`bend ${index} K-factor must be in [0, 1]`);
    const neutralRadius = bendRadius + kFactor * thickness;
    const signedAngle = ((element.direction === 'up' ? 1 : -1) * angleDeg * Math.PI) / 180;
    const allowance = Math.abs(signedAngle) * neutralRadius;
    zones.push({
      index,
      kind: 'bend',
      sStart: s,
      sEnd: s + allowance,
      x,
      z,
      heading,
      neutralRadius,
      bendRadius,
      signedAngle,
      thickness,
    });
    const end = bendPoint(zones[index] as CadBendZone, allowance);
    x = end.x;
    z = end.z;
    heading += signedAngle;
    s += allowance;
  });
  return { zones, developedLength: s, end: { x, z, heading } };
}

/** Cross-section point + heading at developed offset `ds` into a zone. */
function zonePoint(
  zone: CadBendZone,
  ds: number,
): { x: number; z: number; heading: number; normalX: number; normalZ: number } {
  if (zone.kind === 'leg') {
    return {
      x: zone.x + ds * Math.cos(zone.heading),
      z: zone.z + ds * Math.sin(zone.heading),
      heading: zone.heading,
      normalX: -Math.sin(zone.heading) + 0,
      normalZ: Math.cos(zone.heading),
    };
  }
  return bendPoint(zone, ds);
}

function bendPoint(
  zone: CadBendZone,
  ds: number,
): { x: number; z: number; heading: number; normalX: number; normalZ: number } {
  const sign = Math.sign(zone.signedAngle);
  const phi = (sign * ds) / zone.neutralRadius;
  const heading = zone.heading + phi;
  // Centre sits on the fold side of the neutral surface; the point
  // rotates about it, normal pointing away from the centre for an
  // up bend and toward the original top face for a down bend.
  const centreX = zone.x - sign * zone.neutralRadius * Math.sin(zone.heading);
  const centreZ = zone.z + sign * zone.neutralRadius * Math.cos(zone.heading);
  const normalX = -Math.sin(heading) + 0;
  const normalZ = Math.cos(heading);
  return {
    x: centreX - sign * zone.neutralRadius * normalX,
    z: centreZ - sign * zone.neutralRadius * normalZ,
    heading,
    normalX,
    normalZ,
  };
}

function zoneAt(chain: CadBendChain, s: number): CadBendZone {
  if (s < -EPS || s > chain.developedLength + EPS) {
    throw new Error(
      `flat coordinate s=${s} is outside the developed length 0..${chain.developedLength}`,
    );
  }
  const clamped = Math.min(Math.max(s, 0), chain.developedLength);
  const zone =
    chain.zones.find((candidate) => clamped < candidate.sEnd - EPS) ??
    (chain.zones[chain.zones.length - 1] as CadBendZone);
  return zone;
}

/** Map one flat point (s along the development, y along the bend axis). */
export function foldFlatPoint(chain: CadBendChain, s: number, y: number): CadFoldedPoint {
  finite(s, 's');
  finite(y, 'y');
  const zone = zoneAt(chain, s);
  const local = zonePoint(zone, Math.min(Math.max(s, zone.sStart), zone.sEnd) - zone.sStart);
  return {
    point: [local.x, y, local.z],
    normal: [local.normalX, 0, local.normalZ],
    zoneIndex: zone.index,
    zoneKind: zone.kind,
  };
}

export interface CadCutAcrossBendInput {
  elements: CadBendChainElement[];
  /** Closed cut outline in flat coordinates [s, y], mm. */
  polygon: Array<[number, number]>;
  /** Optional sheet width along the bend axis; cut must fit inside. */
  axisLength?: number | undefined;
  /** Max arc step when subdividing inside a bend zone (degrees). */
  maxArcStepDeg?: number | undefined;
}

export interface CadCutSegment {
  from: [number, number, number];
  to: [number, number, number];
  zoneIndex: number;
  zoneKind: 'leg' | 'bend';
  /** Flat (developed) length of this segment. */
  flatLength: number;
}

export interface CadCutAcrossBendResult {
  chain: CadBendChain;
  /** Folded boundary, subdivided at tangent lines / arc steps. */
  boundary: CadFoldedPoint[];
  segments: CadCutSegment[];
  /** Indices of bend zones the cut passes through. */
  crossedBends: number[];
  flatArea: number;
  /**
   * Folded area on the neutral surface. The flat→folded map is an
   * isometry there, so this equals flatArea exactly; the opening on
   * the stretched outer face / compressed inner face differs across
   * bend zones by (r+t)/(r+K·t) and r/(r+K·t) respectively.
   */
  foldedArea: number;
  outerFaceArea: number;
  innerFaceArea: number;
  /** Cut area inside each zone, by zone index. */
  zoneAreas: Array<{ zoneIndex: number; zoneKind: 'leg' | 'bend'; area: number }>;
  flatPerimeter: number;
  foldedPerimeter: number;
  warnings: string[];
}

function segmentsIntersect(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number],
): boolean {
  const orient = (p: [number, number], q: [number, number], r: [number, number]) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 * o2 < -EPS && o3 * o4 < -EPS;
}

function polygonArea(polygon: Array<[number, number]>): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i] as [number, number];
    const [x2, y2] = polygon[(i + 1) % polygon.length] as [number, number];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

/** Validate the flat cut outline against the chain; returns its area. */
function validateCutPolygon(
  chain: CadBendChain,
  polygon: Array<[number, number]>,
  axisLength: number | undefined,
): number {
  if (polygon.length < 3) throw new Error('cut polygon needs at least 3 points');
  if (polygon.length > 4096) throw new Error('cut polygon is capped at 4096 points');
  for (const [s, y] of polygon) {
    finite(s, 'cut s');
    finite(y, 'cut y');
    zoneAt(chain, s);
    if (axisLength !== undefined && (y < -EPS || y > axisLength + EPS)) {
      throw new Error(`cut y=${y} is outside the sheet width 0..${axisLength}`);
    }
  }
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i] as [number, number];
    const b = polygon[(i + 1) % polygon.length] as [number, number];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) <= EPS) {
      throw new Error(`cut polygon edge ${i} has zero length`);
    }
    for (let j = i + 2; j < polygon.length; j++) {
      if (i === 0 && j === polygon.length - 1) continue;
      const c = polygon[j] as [number, number];
      const d = polygon[(j + 1) % polygon.length] as [number, number];
      if (segmentsIntersect(a, b, c, d)) {
        throw new Error(`cut polygon self-intersects at edges ${i} and ${j}`);
      }
    }
  }
  const flatArea = Math.abs(polygonArea(polygon));
  if (flatArea <= EPS) throw new Error('cut polygon has zero area');
  return flatArea;
}

/** Subdivide each flat edge at tangent lines and bend arc steps. */
function subdivideFlatBoundary(
  chain: CadBendChain,
  polygon: Array<[number, number]>,
  maxArcStepDeg: number,
): Array<[number, number]> {
  const boundaries = chain.zones.flatMap((zone) => [zone.sStart, zone.sEnd]);
  const flatBoundary: Array<[number, number]> = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i] as [number, number];
    const b = polygon[(i + 1) % polygon.length] as [number, number];
    const cuts = new Set<number>([0, 1]);
    const ds = b[0] - a[0];
    if (Math.abs(ds) > EPS) {
      for (const boundaryS of boundaries) {
        const t = (boundaryS - a[0]) / ds;
        if (t > EPS && t < 1 - EPS) cuts.add(t);
      }
      for (const zone of chain.zones) {
        if (zone.kind !== 'bend') continue;
        const step = (zone.neutralRadius * maxArcStepDeg * Math.PI) / 180;
        const lo = Math.max(Math.min(a[0], b[0]), zone.sStart);
        const hi = Math.min(Math.max(a[0], b[0]), zone.sEnd);
        for (let sPos = Math.ceil(lo / step) * step; sPos < hi - EPS; sPos += step) {
          if (sPos > lo + EPS) cuts.add((sPos - a[0]) / ds);
        }
      }
    }
    const sorted = [...cuts].sort((p, q) => p - q);
    for (const t of sorted.slice(0, -1)) {
      flatBoundary.push([a[0] + t * ds, a[1] + t * (b[1] - a[1])]);
    }
  }
  return flatBoundary;
}

/** Distortion-risk warnings for a cut crossing the named bends. */
function cutWarnings(
  chain: CadBendChain,
  polygon: Array<[number, number]>,
  crossedBends: number[],
): string[] {
  const warnings: string[] = [];
  const sValues = polygon.map(([s]) => s);
  const yValues = polygon.map(([, y]) => y);
  const sMin = Math.min(...sValues);
  const sMax = Math.max(...sValues);
  const narrowest = Math.min(sMax - sMin, Math.max(...yValues) - Math.min(...yValues));
  for (const bendIndex of crossedBends) {
    const zone = chain.zones[bendIndex] as CadBendZone;
    if (sMin >= zone.sStart - EPS && sMax <= zone.sEnd + EPS) {
      warnings.push(
        `cut lies wholly inside bend ${bendIndex} — the folded hole will distort across the bend radius`,
      );
    }
    const edgeClearance = Math.min(
      ...sValues
        .filter((s) => s > zone.sStart + EPS && s < zone.sEnd - EPS)
        .map((s) => Math.min(s - zone.sStart, zone.sEnd - s)),
      Number.POSITIVE_INFINITY,
    );
    if (edgeClearance < 2 * zone.thickness) {
      warnings.push(
        `cut edge is ${edgeClearance.toFixed(2)} mm from a tangent line of bend ${bendIndex} (< 2× thickness ${zone.thickness} mm) — distortion risk`,
      );
    }
    if (narrowest < zone.thickness) {
      warnings.push(
        `cut feature is narrower than the sheet thickness ${zone.thickness} mm at bend ${bendIndex}`,
      );
    }
  }
  return warnings;
}

/** Clip a flat polygon to an s-band (Sutherland–Hodgman). */
function clipBand(
  polygon: Array<[number, number]>,
  lo: number,
  hi: number,
): Array<[number, number]> {
  let clipped = polygon;
  for (const [bound, keepAbove] of [
    [lo, true],
    [hi, false],
  ] as Array<[number, boolean]>) {
    const next: Array<[number, number]> = [];
    for (let i = 0; i < clipped.length; i++) {
      const current = clipped[i] as [number, number];
      const previous = clipped[(i + clipped.length - 1) % clipped.length] as [number, number];
      const inside = (point: [number, number]) =>
        keepAbove ? point[0] >= bound - EPS : point[0] <= bound + EPS;
      if (inside(current) !== inside(previous)) {
        const t = (bound - previous[0]) / (current[0] - previous[0]);
        next.push([bound, previous[1] + t * (current[1] - previous[1])]);
      }
      if (inside(current)) next.push(current);
    }
    clipped = next;
    if (clipped.length === 0) break;
  }
  return clipped;
}

/** Exact per-zone cut area plus inner/outer face areas. */
function zoneAreasOf(chain: CadBendChain, polygon: Array<[number, number]>) {
  const entries = chain.zones
    .map((zone) => ({
      zoneIndex: zone.index,
      zoneKind: zone.kind,
      area: Math.abs(polygonArea(clipBand(polygon, zone.sStart, zone.sEnd))),
      zone,
    }))
    .filter((entry) => entry.area > EPS);
  let outerFaceArea = 0;
  let innerFaceArea = 0;
  for (const entry of entries) {
    if (entry.zoneKind === 'bend') {
      outerFaceArea +=
        (entry.area * (entry.zone.bendRadius + entry.zone.thickness)) / entry.zone.neutralRadius;
      innerFaceArea += (entry.area * entry.zone.bendRadius) / entry.zone.neutralRadius;
    } else {
      outerFaceArea += entry.area;
      innerFaceArea += entry.area;
    }
  }
  return {
    zoneAreas: entries.map(({ zoneIndex, zoneKind, area }) => ({ zoneIndex, zoneKind, area })),
    outerFaceArea,
    innerFaceArea,
  };
}

/**
 * Propagate a flat-state cut to the folded sheet: subdivide the
 * outline where it crosses tangent lines and inside bend zones,
 * map every vertex through the bend chain, classify each resulting
 * segment, and flag distortion risks.
 */
export function cutAcrossBend(input: CadCutAcrossBendInput): CadCutAcrossBendResult {
  const chain = buildBendChain(input.elements);
  const polygon = input.polygon;
  const flatArea = validateCutPolygon(chain, polygon, input.axisLength);
  const maxArcStepDeg = input.maxArcStepDeg ?? 5;
  if (!(maxArcStepDeg > 0) || maxArcStepDeg > 90) {
    throw new Error('maxArcStepDeg must be in (0, 90]');
  }
  const flatBoundary = subdivideFlatBoundary(chain, polygon, maxArcStepDeg);
  const boundary = flatBoundary.map(([s, y]) => foldFlatPoint(chain, s, y));
  const segments: CadCutSegment[] = flatBoundary.map((from, i) => {
    const to = flatBoundary[(i + 1) % flatBoundary.length] as [number, number];
    const midZone = zoneAt(chain, (from[0] + to[0]) / 2);
    return {
      from: (boundary[i] as CadFoldedPoint).point,
      to: (boundary[(i + 1) % boundary.length] as CadFoldedPoint).point,
      zoneIndex: midZone.index,
      zoneKind: midZone.kind,
      flatLength: Math.hypot(to[0] - from[0], to[1] - from[1]),
    };
  });
  const crossedBends = [
    ...new Set(segments.filter((seg) => seg.zoneKind === 'bend').map((seg) => seg.zoneIndex)),
  ].sort((p, q) => p - q);
  const { zoneAreas, outerFaceArea, innerFaceArea } = zoneAreasOf(chain, polygon);
  return {
    chain,
    boundary,
    segments,
    crossedBends,
    flatArea,
    foldedArea: flatArea,
    outerFaceArea,
    innerFaceArea,
    zoneAreas,
    flatPerimeter: segments.reduce((sum, seg) => sum + seg.flatLength, 0),
    foldedPerimeter: segments.reduce(
      (sum, seg) =>
        sum + Math.hypot(seg.to[0] - seg.from[0], seg.to[1] - seg.from[1], seg.to[2] - seg.from[2]),
      0,
    ),
    warnings: cutWarnings(chain, polygon, crossedBends),
  };
}
