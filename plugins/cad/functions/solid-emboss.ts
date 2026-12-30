/**
 * Emboss / deboss engine (Fusion parity §4: "Emboss: sketch/profile
 * onto curved face, depth, taper" and its deboss counterpart).
 * Pure catalogue + resolution shared by the panel, the
 * cad.emboss.* procedures (auto-MCP) and tests; the OCCT kernel
 * (packages/server/src/cad/kernel.py `emboss_tool`) re-derives the
 * same radii and builds the tool solid. Units are mm.
 * Junk-tolerant: never throws, warnings name the junk.
 *
 * Semantics: the profile sketch lives in tangent-plane coordinates
 * on a cylindrical face (x = circumferential, y = axial — the same
 * frame as a `tangent-cylinder` sketch host). The profile is
 * projected radially: the tool is the profile prism lofted along
 * the radial direction, intersected with the annular shell between
 * the face radius and radius ± depth, so the raised (emboss) or
 * engraved (deboss) face conforms to the cylinder. Positive taper
 * narrows the profile away from the cylindrical face by
 * depth·tan(taper) per side. The cylinder is named on the feature
 * or taken from the sketch's tangent-cylinder host.
 */

import type { CadEmbossFeature, CadEmbossMode } from '../cad-types';

export type { CadEmbossMode };
export type Vec3 = [number, number, number];

export const EMBOSS_MODES: CadEmbossMode[] = ['emboss', 'deboss'];
export const MAX_EMBOSS_TAPER_DEG = 45;

export function solidEmbossCatalogue() {
  return {
    modes: EMBOSS_MODES,
    maxTaperDeg: MAX_EMBOSS_TAPER_DEG,
    defaults: { mode: 'emboss', depth: 2, taperAngle: 0, radius: 10, angleDeg: 0 },
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export interface EmbossInput {
  mode?: CadEmbossMode | undefined;
  depth?: number | undefined;
  taperAngle?: number | undefined;
  centre?: [number, number] | undefined;
  radius?: number | undefined;
  angleDeg?: number | undefined;
  /** Profile extents in tangent-plane coordinates, when known. */
  profileWidth?: number | undefined;
  profileHeight?: number | undefined;
}

export interface ResolvedEmboss {
  mode: CadEmbossMode;
  /** Boolean the feature applies: emboss joins, deboss cuts. */
  operation: 'join' | 'cut';
  centre: [number, number];
  radius: number;
  depth: number;
  taperAngle: number;
  /** Per-side narrowing at the far face: depth·tan(taper). */
  taperOffset: number;
  /** Annular shell the tool is clipped to. */
  innerRadius: number;
  outerRadius: number;
  angleDeg: number;
  /** Point where the profile centre touches the cylindrical face. */
  tangentPoint: Vec3;
  /** Radial outward direction at the tangent point. */
  normal: Vec3;
  /** Circumferential direction (profile +x). */
  xAxis: Vec3;
  /** Axial direction (profile +y). */
  yAxis: Vec3;
  /** Angular span of the profile width on the face, degrees. */
  wrapAngleDeg: number | null;
  /** Profile size at the far face after taper, when known. */
  farWidth: number | null;
  farHeight: number | null;
  warnings: string[];
}

export function resolveEmboss(input: EmbossInput = {}): ResolvedEmboss {
  const warnings: string[] = [];
  const mode: CadEmbossMode = input.mode === 'deboss' ? 'deboss' : 'emboss';
  if (input.mode !== undefined && !EMBOSS_MODES.includes(input.mode))
    warnings.push(`unknown emboss mode ${String(input.mode)}; using emboss`);

  let radius = finite(input.radius, 10);
  if (radius <= 0) {
    warnings.push(`cylinder radius ${radius} must be positive; using 10`);
    radius = 10;
  }
  let depth = finite(input.depth, 2);
  if (depth <= 0) {
    warnings.push(`emboss depth ${depth} must be positive; using 2`);
    depth = 2;
  }
  if (mode === 'deboss' && depth >= radius)
    warnings.push(`deboss depth ${depth} reaches the cylinder axis (radius ${radius})`);

  let taperAngle = finite(input.taperAngle, 0);
  if (Math.abs(taperAngle) > MAX_EMBOSS_TAPER_DEG) {
    warnings.push(`taper angle ${taperAngle} clamped to ±${MAX_EMBOSS_TAPER_DEG} degrees`);
    taperAngle = Math.sign(taperAngle) * MAX_EMBOSS_TAPER_DEG;
  }
  const taperOffset = depth * Math.tan((taperAngle * Math.PI) / 180);

  const centre: [number, number] = [finite(input.centre?.[0], 0), finite(input.centre?.[1], 0)];
  const angleDeg = ((finite(input.angleDeg, 0) % 360) + 360) % 360;
  const a = (angleDeg * Math.PI) / 180;
  const normal: Vec3 = [Math.cos(a), Math.sin(a), 0];
  const xAxis: Vec3 = [-Math.sin(a), Math.cos(a), 0];

  const width =
    input.profileWidth !== undefined && finite(input.profileWidth, 0) > 0
      ? input.profileWidth
      : null;
  const height =
    input.profileHeight !== undefined && finite(input.profileHeight, 0) > 0
      ? input.profileHeight
      : null;
  const farWidth = width === null ? null : width - 2 * taperOffset;
  const farHeight = height === null ? null : height - 2 * taperOffset;
  if ((farWidth !== null && farWidth <= 0) || (farHeight !== null && farHeight <= 0))
    warnings.push('taper narrows the profile to nothing before the far face');
  const wrapAngleDeg = width === null ? null : (2 * Math.atan(width / 2 / radius) * 180) / Math.PI;
  if (wrapAngleDeg !== null && wrapAngleDeg > 180)
    warnings.push(`profile wraps ${wrapAngleDeg.toFixed(1)} degrees around the cylinder`);

  return {
    mode,
    operation: mode === 'emboss' ? 'join' : 'cut',
    centre,
    radius,
    depth,
    taperAngle,
    taperOffset,
    innerRadius: mode === 'emboss' ? radius : radius - depth,
    outerRadius: mode === 'emboss' ? radius + depth : radius,
    angleDeg,
    tangentPoint: [centre[0] + radius * normal[0], centre[1] + radius * normal[1], 0],
    normal,
    xAxis,
    yAxis: [0, 0, 1],
    wrapAngleDeg,
    farWidth,
    farHeight,
    warnings,
  };
}

/** Build a stored emboss/deboss feature from resolved values. */
export function embossFeature(
  input: EmbossInput & { id: string; name: string; sketchId: string },
): CadEmbossFeature {
  const resolved = resolveEmboss(input);
  return {
    id: input.id,
    kind: 'emboss',
    name: input.name,
    sketchId: input.sketchId,
    mode: resolved.mode,
    depth: resolved.depth,
    taperAngle: resolved.taperAngle,
    cylinder: {
      centre: resolved.centre,
      radius: resolved.radius,
      angleDeg: resolved.angleDeg,
    },
    operation: resolved.operation,
  };
}
