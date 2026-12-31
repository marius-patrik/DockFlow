/**
 * Sheet-metal corner seam / rip engine (Fusion parity §7: "Corner seam /
 * rip corner for closed corners"). Pure catalogue + resolution shared by
 * the panel, the cad.cornerSeam.* procedures (auto-MCP) and tests; the
 * kernel / flat-pattern builder re-derive geometry from the same fields.
 * Units are millimetres, angles degrees. Junk-tolerant: never throws on
 * persisted shapes.
 *
 * Model: two edge flanges (walls A and B) rise from adjacent base edges
 * whose outer mould lines meet at a plan corner with interior angle
 * `cornerAngleDeg` (90 for a rectangular tray). Each wall has thickness
 * `thickness` and height measured from the base outer face. A seam type
 * decides how the two wall ends meet at that corner, and the engine
 * resolves the end trims (how far each wall end stops short of the
 * theoretical outer corner, measured along its own wall), the flat-blank
 * corner notch that must be removed so the corner can fold, and the
 * resulting seam face / weld / contact measures:
 *
 * - `butt`: wall A runs through to the outer corner; wall B butts
 *   against A's inner face, so B stops `thickness / sin(angle)` short
 *   (exactly one thickness at 90°), plus the requested gap.
 * - `miter`: both ends are cut on the corner bisector; each stops
 *   `(thickness / 2) / tan(angle / 2)` short (half a thickness at 90°),
 *   the miter face is `thickness / sin(angle / 2)` wide.
 * - `overlap`: wall A runs through; wall B laps past the corner over
 *   A's outer face by `overlapLength` (a negative trim = extension),
 *   giving a contact patch for spot welds / rivets instead of a weld
 *   seam. The lap must clear A's thickness, so the folded gap is at
 *   least the requested gap.
 * - `rip`: neither wall is trimmed; a narrow slit is ripped into the
 *   base corner in the flat blank so the closed corner can fold
 *   without a relief notch. The slit runs from the blank corner to
 *   just past the bend tangent (`bendRadius + thickness`), and the
 *   folded opening is the slit width projected on the bisector.
 */

export type CadCornerSeamType = 'butt' | 'miter' | 'overlap' | 'rip';

export const CORNER_SEAM_TYPES: CadCornerSeamType[] = ['butt', 'miter', 'overlap', 'rip'];

export function cornerSeamCatalogue() {
  return {
    seamTypes: CORNER_SEAM_TYPES,
    defaults: { cornerAngleDeg: 90, gap: 0.2, overlapLength: 10 },
    limits: {
      minCornerAngleDeg: 20,
      maxCornerAngleDeg: 175,
      maxCornersPerPlan: 64,
      /** Gap below this fraction of thickness risks tearing on fold. */
      minGapThicknessRatio: 0.05,
      /** Closed corner: folded gap at or below this reads as closed. */
      closedGapMm: 0.5,
    },
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const positive = (value: unknown, fallback: number): number => {
  const n = finite(value, fallback);
  return n > 0 ? n : fallback;
};

const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value));

export interface CadCornerSeamInput {
  seamType?: CadCornerSeamType | undefined;
  thickness?: number | undefined;
  bendRadius?: number | undefined;
  /** Wall heights from the base outer face, mm. */
  heightA?: number | undefined;
  heightB?: number | undefined;
  /** Interior plan angle between the walls, degrees (default 90). */
  cornerAngleDeg?: number | undefined;
  /** Requested folded gap between wall ends, mm (default 0.2). */
  gap?: number | undefined;
  /** Lap length for `overlap`, mm (default 10). */
  overlapLength?: number | undefined;
  /** Slit width for `rip`, mm (default: max(gap, thickness / 2)). */
  ripWidth?: number | undefined;
}

export interface CadCornerSeamResolution {
  seamType: CadCornerSeamType;
  thickness: number;
  bendRadius: number;
  heightA: number;
  heightB: number;
  cornerAngleDeg: number;
  /** Folded gap between the wall ends (0 for a closed overlap lap). */
  gap: number;
  /** End trim per wall from the theoretical outer corner; negative = extension past it. */
  trimA: number;
  trimB: number;
  /** Miter cut angle from each wall's end square, degrees (miter only, else 0). */
  miterAngleDeg: number;
  /** Straight vertical seam length: shorter wall above the bend tangent. */
  seamLength: number;
  /** Height mismatch between the walls at the corner. */
  topMismatch: number;
  /** Width of the meeting face (butt/miter) or lap (overlap); rip slit width. */
  seamFaceWidth: number;
  /** Meeting-face area (butt/miter) or lap contact area (overlap); 0 for rip. */
  seamFaceArea: number;
  /** Weld run length: butt/miter seam, 0 for overlap/rip. */
  weldLength: number;
  /** Spot-weld / rivet count at a 25 mm pitch for overlap, else 0. */
  fastenerCount: number;
  /** Flat-blank corner notch removed so the corner folds (rip: the slit). */
  notch: {
    widthA: number;
    widthB: number;
    area: number;
    /** Notch outline in blank corner coordinates, origin at the corner. */
    polygon: Array<[number, number]>;
  };
  /** Rip slit length into the base (rip only, else 0). */
  ripLength: number;
  closedCorner: boolean;
  warnings: string[];
}

/** Resolve one closed corner seam / rip from persisted or panel input. */
export function resolveCornerSeam(input: CadCornerSeamInput = {}): CadCornerSeamResolution {
  const warnings: string[] = [];
  const seamType: CadCornerSeamType = CORNER_SEAM_TYPES.includes(
    input.seamType as CadCornerSeamType,
  )
    ? (input.seamType as CadCornerSeamType)
    : 'butt';
  if (input.seamType !== undefined && seamType !== input.seamType) {
    warnings.push(`unknown seam type ${String(input.seamType)} — using butt`);
  }
  const thickness = positive(input.thickness, 2);
  const bendRadius = Math.max(finite(input.bendRadius, thickness), 0);
  const heightA = positive(input.heightA, 20);
  const heightB = positive(input.heightB, heightA);
  const rawAngle = finite(input.cornerAngleDeg, 90);
  const cornerAngleDeg = clamp(rawAngle, 20, 175);
  if (cornerAngleDeg !== rawAngle) {
    warnings.push(`corner angle ${rawAngle}° clamped to ${cornerAngleDeg}°`);
  }
  const requestedGap = Math.max(finite(input.gap, 0.2), 0);
  const angleRad = (cornerAngleDeg * Math.PI) / 180;
  const halfRad = angleRad / 2;

  if (bendRadius < thickness) {
    warnings.push(
      `bend radius ${bendRadius} mm is below sheet thickness ${thickness} mm — cracking risk`,
    );
  }
  const minHeight = Math.min(heightA, heightB);
  if (minHeight < bendRadius + 4 * thickness) {
    warnings.push(
      `shorter wall height ${minHeight} mm is below bend radius + 4× thickness (${bendRadius + 4 * thickness} mm)`,
    );
  }
  if (seamType !== 'overlap' && requestedGap < 0.05 * thickness) {
    warnings.push(
      `gap ${requestedGap} mm is below 5% of thickness — corner may tear or bind on fold`,
    );
  }

  let trimA = 0;
  let trimB = 0;
  let gap = requestedGap;
  let miterAngleDeg = 0;
  let seamFaceWidth = thickness;
  let ripLength = 0;

  if (seamType === 'butt') {
    trimA = 0;
    trimB = thickness / Math.sin(angleRad) + requestedGap;
    seamFaceWidth = thickness;
  } else if (seamType === 'miter') {
    const trim = thickness / 2 / Math.tan(halfRad) + requestedGap / 2;
    trimA = trim;
    trimB = trim;
    miterAngleDeg = 90 - cornerAngleDeg / 2;
    seamFaceWidth = thickness / Math.sin(halfRad);
  } else if (seamType === 'overlap') {
    const overlapLength = positive(input.overlapLength, 10);
    trimA = 0;
    trimB = -overlapLength;
    gap = 0;
    seamFaceWidth = overlapLength;
    if (overlapLength < 3 * thickness) {
      warnings.push(
        `overlap ${overlapLength} mm is below 3× thickness (${3 * thickness} mm) — weak lap joint`,
      );
    }
  } else {
    // rip
    const ripWidth = positive(input.ripWidth, Math.max(requestedGap, thickness / 2));
    trimA = 0;
    trimB = 0;
    ripLength = bendRadius + thickness + requestedGap;
    gap = ripWidth * Math.sin(halfRad);
    seamFaceWidth = ripWidth;
    if (ripWidth > thickness) {
      warnings.push(
        `rip width ${ripWidth} mm exceeds sheet thickness ${thickness} mm — corner will read open`,
      );
    }
  }

  const seamLength = Math.max(minHeight - bendRadius - thickness, 0);
  const seamFaceArea = seamType === 'rip' ? 0 : seamFaceWidth * seamLength;
  const weldLength = seamType === 'butt' || seamType === 'miter' ? seamLength : 0;
  const fastenerCount = seamType === 'overlap' ? Math.max(Math.ceil(seamLength / 25), 1) : 0;

  // Flat-blank notch: the corner square between the two developed walls.
  // Each side spans the bend tangent offset (bendRadius + thickness)
  // plus that wall's trim; a rip replaces the square with its slit.
  let notch: CadCornerSeamResolution['notch'];
  if (seamType === 'rip') {
    const w = seamFaceWidth;
    notch = {
      widthA: ripLength,
      widthB: w,
      area: ripLength * w,
      polygon: [
        [0, 0],
        [ripLength, 0],
        [ripLength, w],
        [0, w],
      ],
    };
  } else {
    const widthA = bendRadius + thickness + Math.max(trimA, 0);
    const widthB = bendRadius + thickness + Math.max(trimB, 0);
    notch = {
      widthA,
      widthB,
      area: widthA * widthB,
      polygon: [
        [0, 0],
        [widthA, 0],
        [widthA, widthB],
        [0, widthB],
      ],
    };
  }

  return {
    seamType,
    thickness,
    bendRadius,
    heightA,
    heightB,
    cornerAngleDeg,
    gap,
    trimA,
    trimB,
    miterAngleDeg,
    seamLength,
    topMismatch: Math.abs(heightA - heightB),
    seamFaceWidth,
    seamFaceArea,
    weldLength,
    fastenerCount,
    notch,
    ripLength,
    closedCorner: gap <= 0.5,
    warnings,
  };
}

export interface CadCornerSeamPlan {
  corners: CadCornerSeamResolution[];
  totalWeldLength: number;
  totalFasteners: number;
  totalNotchArea: number;
  closedCorners: number;
  warnings: string[];
}

/** Resolve every corner of a part (e.g. the four corners of a tray). */
export function planCornerSeams(inputs: CadCornerSeamInput[] = []): CadCornerSeamPlan {
  const warnings: string[] = [];
  const list = Array.isArray(inputs) ? inputs : [];
  if (list.length > 64) {
    warnings.push(`corner plan capped at 64 corners (${list.length} given)`);
  }
  const corners = list.slice(0, 64).map((input, index) => {
    const resolved = resolveCornerSeam(input ?? {});
    for (const warning of resolved.warnings) warnings.push(`corner ${index + 1}: ${warning}`);
    return resolved;
  });
  return {
    corners,
    totalWeldLength: corners.reduce((sum, c) => sum + c.weldLength, 0),
    totalFasteners: corners.reduce((sum, c) => sum + c.fastenerCount, 0),
    totalNotchArea: corners.reduce((sum, c) => sum + c.notch.area, 0),
    closedCorners: corners.filter((c) => c.closedCorner).length,
    warnings,
  };
}
