/**
 * Loft section generation (Fusion parity §4, PLAN 36,
 * .agents/notes/requirements/fusion360.md "Loft: multiple profiles,
 * guide rails, centreline", "Loft: tangent/smooth condition at
 * start/end profiles", "Loft: closed loft (wrap-around), ruled vs
 * smooth surface"). Pure: given profile polylines (already resolved
 * to 3D by the caller), resample them to a common point count by arc
 * length and generate the intermediate sections a kernel lofts
 * through. Ruled lofts interpolate linearly between profiles; smooth
 * lofts use Catmull-Rom across the profile sequence, with the start
 * and end conditions supplying the phantom profile beyond each end
 * ('free' duplicates the end profile, 'smooth' reflects the adjacent
 * span for C1 continuation, 'tangent' offsets along a supplied or
 * span-derived direction by a magnitude). Guide rails and a
 * centreline pull interior sections only — profiles themselves are
 * never moved, so a rail that misses a profile is reported by its
 * deviation instead of silently deforming the profile. A closed
 * loft adds the wrap span from the last profile back to the first
 * and repeats the first section at the end for the kernel.
 */

export type LoftVec3 = [number, number, number];
export type LoftEndCondition = 'free' | 'tangent' | 'smooth';

export interface LoftGuideRail {
  id: string;
  points: LoftVec3[];
  /** Anchor position along the profile, 0..1 by resampled index. */
  anchorU: number;
  /** Cosine falloff width around the anchor, in profile points. */
  falloffPoints?: number | undefined;
}

export interface LoftSectionsInput {
  profiles: LoftVec3[][];
  /** Profiles are closed loops; resampling includes the closing edge. */
  closedProfile?: boolean | undefined;
  /** Wrap the loft from the last profile back to the first. */
  closed?: boolean | undefined;
  /** Linear interpolation between profiles instead of Catmull-Rom. */
  ruled?: boolean | undefined;
  /** Interior sections generated per profile span. Default 4. */
  stationsPerSpan?: number | undefined;
  startCondition?: LoftEndCondition | undefined;
  endCondition?: LoftEndCondition | undefined;
  /** Tangent direction at the start profile (need not be unit). */
  startTangent?: LoftVec3 | undefined;
  endTangent?: LoftVec3 | undefined;
  /** Tangent magnitude in mm; defaults to the adjacent span length. */
  startTangentMagnitude?: number | undefined;
  endTangentMagnitude?: number | undefined;
  guideRails?: LoftGuideRail[] | undefined;
  centreline?: LoftVec3[] | undefined;
  /** Rail/profile miss above this (mm) is warned. Default 0.01. */
  railTolerance?: number | undefined;
}

export interface LoftRailReport {
  id: string;
  anchorIndex: number;
  /** Largest distance from the rail to the anchored profile point. */
  maxProfileDeviation: number;
}

export interface LoftSections {
  /** Sections in loft order, profiles included verbatim (resampled). */
  sections: LoftVec3[][];
  /** Index into `sections` of each input profile. */
  profileSectionIndexes: number[];
  profilePointCount: number;
  closed: boolean;
  ruled: boolean;
  rails: LoftRailReport[];
  /** Largest centroid shift applied by the centreline, mm. */
  maxCentrelineShift: number;
  warnings: string[];
}

const add = (a: LoftVec3, b: LoftVec3): LoftVec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: LoftVec3, b: LoftVec3): LoftVec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: LoftVec3, s: number): LoftVec3 => [a[0] * s, a[1] * s, a[2] * s];
const len = (a: LoftVec3) => Math.hypot(a[0], a[1], a[2]);
const lerp = (a: LoftVec3, b: LoftVec3, t: number): LoftVec3 => add(a, scale(sub(b, a), t));
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const roundPoint = (p: LoftVec3): LoftVec3 => [round6(p[0]), round6(p[1]), round6(p[2])];

const finitePoint = (p: LoftVec3): boolean =>
  Array.isArray(p) && p.length === 3 && p.every((v) => Number.isFinite(v));

function cleanPolyline(points: LoftVec3[] | undefined): LoftVec3[] {
  if (!Array.isArray(points)) return [];
  return points.filter(finitePoint).map((p) => [p[0], p[1], p[2]] as LoftVec3);
}

/** Arc-length resample to `count` points; closed loops wrap the last edge. */
function resample(points: LoftVec3[], count: number, closed: boolean): LoftVec3[] {
  const segments: Array<{ from: LoftVec3; to: LoftVec3; length: number }> = [];
  const edges = closed ? points.length : points.length - 1;
  let total = 0;
  for (let i = 0; i < edges; i++) {
    const from = points[i] as LoftVec3;
    const to = points[(i + 1) % points.length] as LoftVec3;
    const length = len(sub(to, from));
    segments.push({ from, to, length });
    total += length;
  }
  if (total === 0) return Array.from({ length: count }, () => points[0] as LoftVec3);
  const out: LoftVec3[] = [];
  let segment = 0;
  let walked = 0;
  for (let i = 0; i < count; i++) {
    const target = closed ? (total * i) / count : (total * i) / (count - 1);
    while (segment < segments.length - 1 && walked + (segments[segment]?.length ?? 0) < target) {
      walked += segments[segment]?.length ?? 0;
      segment++;
    }
    const current = segments[segment] as { from: LoftVec3; to: LoftVec3; length: number };
    const t = current.length === 0 ? 0 : (target - walked) / current.length;
    out.push(lerp(current.from, current.to, Math.min(1, Math.max(0, t))));
  }
  return out;
}

/** Point at arc-length fraction `t` (0..1) along an open polyline. */
function samplePolyline(points: LoftVec3[], t: number): LoftVec3 {
  if (points.length === 1) return points[0] as LoftVec3;
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const length = len(sub(points[i + 1] as LoftVec3, points[i] as LoftVec3));
    lengths.push(length);
    total += length;
  }
  if (total === 0) return points[0] as LoftVec3;
  let target = Math.min(1, Math.max(0, t)) * total;
  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i] as number;
    if (target <= length || i === lengths.length - 1) {
      const f = length === 0 ? 0 : target / length;
      return lerp(points[i] as LoftVec3, points[i + 1] as LoftVec3, Math.min(1, f));
    }
    target -= length;
  }
  return points[points.length - 1] as LoftVec3;
}

const centroid = (points: LoftVec3[]): LoftVec3 =>
  scale(
    points.reduce<LoftVec3>((sum, p) => add(sum, p), [0, 0, 0]),
    1 / Math.max(1, points.length),
  );

/** Catmull-Rom through p1..p2 with neighbours p0/p3, per point index. */
function catmullRom(p0: LoftVec3, p1: LoftVec3, p2: LoftVec3, p3: LoftVec3, t: number): LoftVec3 {
  const t2 = t * t;
  const t3 = t2 * t;
  const axis = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [
    axis(p0[0], p1[0], p2[0], p3[0]),
    axis(p0[1], p1[1], p2[1], p3[1]),
    axis(p0[2], p1[2], p2[2], p3[2]),
  ];
}

/** Phantom profile beyond an end, per the end condition. */
function phantomProfile(
  end: LoftVec3[],
  neighbour: LoftVec3[],
  condition: LoftEndCondition,
  tangent: LoftVec3 | undefined,
  magnitude: number | undefined,
): LoftVec3[] {
  if (condition === 'free') return end;
  if (condition === 'smooth') return end.map((p, i) => sub(scale(p, 2), neighbour[i] as LoftVec3));
  const span = sub(centroid(end), centroid(neighbour));
  const direction =
    tangent && finitePoint(tangent) && len(tangent) > 0
      ? scale(tangent, 1 / len(tangent))
      : len(span) > 0
        ? scale(span, 1 / len(span))
        : ([0, 0, 1] as LoftVec3);
  const distance =
    magnitude !== undefined && Number.isFinite(magnitude) && magnitude > 0 ? magnitude : len(span);
  return end.map((p) => add(p, scale(direction, distance)));
}

type CleanRail = LoftGuideRail & { points: LoftVec3[] };

/** Pull one interior section toward its rails and centreline. */
function applyGuides(
  section: LoftVec3[],
  rails: CleanRail[],
  railReports: LoftRailReport[],
  centreline: LoftVec3[],
  globalT: number,
  weight: number,
  closedProfile: boolean,
): { section: LoftVec3[]; centrelineShift: number } {
  const pointCount = section.length;
  let out = section;
  for (const [railIndex, rail] of rails.entries()) {
    const report = railReports[railIndex] as LoftRailReport;
    const anchor = out[report.anchorIndex] as LoftVec3;
    const delta = scale(sub(samplePolyline(rail.points, globalT), anchor), weight);
    const falloff = Math.max(0, rail.falloffPoints ?? pointCount / 4);
    out = out.map((point, i) => {
      const distance = Math.abs(i - report.anchorIndex);
      const wrapped = closedProfile ? Math.min(distance, pointCount - distance) : distance;
      const f =
        falloff === 0
          ? wrapped === 0
            ? 1
            : 0
          : Math.max(0, Math.cos((Math.PI / 2) * Math.min(1, wrapped / falloff)));
      return add(point, scale(delta, f * f));
    });
  }
  let centrelineShift = 0;
  if (centreline.length >= 2) {
    const shift = scale(sub(samplePolyline(centreline, globalT), centroid(out)), weight);
    centrelineShift = len(shift);
    out = out.map((point) => add(point, shift));
  }
  return { section: out, centrelineShift };
}

export function loftSections(input: LoftSectionsInput): LoftSections {
  const warnings: string[] = [];
  const closed = input.closed === true;
  const ruled = input.ruled === true;
  const closedProfile = input.closedProfile === true;
  const stations = Math.min(64, Math.max(0, Math.floor(input.stationsPerSpan ?? 4)));
  const profiles = (Array.isArray(input.profiles) ? input.profiles : [])
    .map(cleanPolyline)
    .filter((profile) => profile.length >= 2);
  const empty: LoftSections = {
    sections: [],
    profileSectionIndexes: [],
    profilePointCount: 0,
    closed,
    ruled,
    rails: [],
    maxCentrelineShift: 0,
    warnings,
  };
  if (profiles.length < 2) {
    warnings.push('loft needs at least two profiles with two or more points');
    return empty;
  }
  if (closed && profiles.length < 3) {
    warnings.push('closed loft needs at least three profiles');
    return empty;
  }
  const pointCount = Math.max(...profiles.map((profile) => profile.length));
  const resampled = profiles.map((profile) => resample(profile, pointCount, closedProfile));

  const startCondition = input.startCondition ?? 'free';
  const endCondition = input.endCondition ?? 'free';
  if (ruled && (startCondition !== 'free' || endCondition !== 'free')) {
    warnings.push('end conditions apply to smooth lofts only; ruled loft ignores them');
  }
  if (closed && (startCondition !== 'free' || endCondition !== 'free')) {
    warnings.push('closed loft has no ends; end conditions ignored');
  }

  // Profile sequence extended with phantoms (open) or wrapped (closed)
  // so every span has Catmull-Rom neighbours.
  const first = resampled[0] as LoftVec3[];
  const last = resampled[resampled.length - 1] as LoftVec3[];
  const extended = closed
    ? [last, ...resampled, first, resampled[1] as LoftVec3[]]
    : [
        phantomProfile(
          first,
          resampled[1] as LoftVec3[],
          startCondition,
          // Tangent is the direction of travel; the start phantom
          // lies opposite it, the end phantom along it.
          input.startTangent ? scale(input.startTangent, -1) : undefined,
          input.startTangentMagnitude,
        ),
        ...resampled,
        phantomProfile(
          last,
          resampled[resampled.length - 2] as LoftVec3[],
          endCondition,
          input.endTangent,
          input.endTangentMagnitude,
        ),
      ];
  // Spans run between extended[1..] profile starts; a closed loft has
  // one extra span wrapping back to the first profile.
  const spanCount = closed ? resampled.length : resampled.length - 1;

  const rails = (input.guideRails ?? [])
    .map((rail) => ({ ...rail, points: cleanPolyline(rail.points) }))
    .filter((rail) => {
      if (rail.points.length < 2) {
        warnings.push(`guide rail ${rail.id} needs at least two points; dropped`);
        return false;
      }
      return true;
    });
  const railTolerance = input.railTolerance ?? 0.01;
  const railReports: LoftRailReport[] = rails.map((rail) => {
    const anchorIndex = Math.round(Math.min(1, Math.max(0, rail.anchorU)) * (pointCount - 1));
    let maxDeviation = 0;
    resampled.forEach((profile, index) => {
      const t = closed ? index / resampled.length : index / (resampled.length - 1);
      const deviation = len(sub(samplePolyline(rail.points, t), profile[anchorIndex] as LoftVec3));
      maxDeviation = Math.max(maxDeviation, deviation);
    });
    if (maxDeviation > railTolerance) {
      warnings.push(
        `guide rail ${rail.id} misses a profile by ${round6(maxDeviation)} mm; profiles are not moved`,
      );
    }
    return { id: rail.id, anchorIndex, maxProfileDeviation: round6(maxDeviation) };
  });

  const centreline = cleanPolyline(input.centreline);
  if (input.centreline && centreline.length < 2) {
    warnings.push('centreline needs at least two points; ignored');
  }

  const sections: LoftVec3[][] = [];
  const profileSectionIndexes: number[] = [];
  let maxCentrelineShift = 0;
  for (let span = 0; span < spanCount; span++) {
    const p0 = extended[span] as LoftVec3[];
    const p1 = extended[span + 1] as LoftVec3[];
    const p2 = extended[span + 2] as LoftVec3[];
    const p3 = extended[span + 3] as LoftVec3[];
    profileSectionIndexes.push(sections.length);
    sections.push(p1.map(roundPoint));
    for (let station = 1; station <= stations; station++) {
      const t = station / (stations + 1);
      const globalT = (span + t) / spanCount;
      // Interior-only weight: rails/centreline never move a profile.
      const weight = Math.sin(Math.PI * t);
      let section = p1.map((point, i) =>
        ruled
          ? lerp(point, p2[i] as LoftVec3, t)
          : catmullRom(p0[i] as LoftVec3, point, p2[i] as LoftVec3, p3[i] as LoftVec3, t),
      );
      const guided = applyGuides(
        section,
        rails,
        railReports,
        centreline,
        globalT,
        weight,
        closedProfile,
      );
      maxCentrelineShift = Math.max(maxCentrelineShift, guided.centrelineShift);
      section = guided.section;
      sections.push(section.map(roundPoint));
    }
  }
  if (closed) {
    sections.push(first.map(roundPoint));
  } else {
    profileSectionIndexes.push(sections.length);
    sections.push(last.map(roundPoint));
  }

  return {
    sections,
    profileSectionIndexes,
    profilePointCount: pointCount,
    closed,
    ruled,
    rails: railReports,
    maxCentrelineShift: round6(maxCentrelineShift),
    warnings,
  };
}
