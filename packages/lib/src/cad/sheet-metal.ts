import type {
  CadDesign,
  CadSheetEdge,
  CadSheetMetalRule,
  CadSketchEntity,
} from '@dockflow/lib/cad/cad-types';

/**
 * Sheet-metal engine (Fusion parity §7): rule library, bend allowance /
 * deduction, flat-pattern generation from the feature program, DXF and
 * bend-table export, stock nesting, and bend-feasibility warnings.
 * Pure and server-safe — the kernel builds the folded solid with the
 * same geometry definitions (packages/server/src/cad/kernel.py), this module derives
 * the developed blank. Units are millimetres, angles degrees.
 */

export const DEFAULT_SHEET_METAL_RULE: CadSheetMetalRule = {
  name: 'Steel 2 mm',
  material: 'mild steel',
  thickness: 2,
  bendRadius: 2,
  kFactor: 0.44,
  reliefShape: 'rectangular',
  reliefWidth: 0,
  reliefDepth: 2,
  density: 7.85,
};

/** Built-in rule library: material defaults shared across designs. */
export const SHEET_METAL_RULE_LIBRARY: CadSheetMetalRule[] = [
  DEFAULT_SHEET_METAL_RULE,
  {
    name: 'Steel 1 mm',
    material: 'mild steel',
    thickness: 1,
    bendRadius: 1,
    kFactor: 0.44,
    reliefShape: 'rectangular',
    reliefWidth: 0,
    reliefDepth: 1,
    density: 7.85,
  },
  {
    name: 'Steel 3 mm',
    material: 'mild steel',
    thickness: 3,
    bendRadius: 3,
    kFactor: 0.44,
    reliefShape: 'rectangular',
    reliefWidth: 0,
    reliefDepth: 3,
    density: 7.85,
  },
  {
    name: 'Stainless 1.5 mm',
    material: 'stainless steel',
    thickness: 1.5,
    bendRadius: 2.25,
    kFactor: 0.45,
    reliefShape: 'round',
    reliefWidth: 0,
    reliefDepth: 1.5,
    density: 7.9,
  },
  {
    name: 'Aluminium 2 mm',
    material: 'aluminium',
    thickness: 2,
    bendRadius: 2,
    kFactor: 0.38,
    reliefShape: 'rectangular',
    reliefWidth: 0,
    reliefDepth: 2,
    density: 2.7,
  },
  {
    name: 'Aluminium 1 mm',
    material: 'aluminium',
    thickness: 1,
    bendRadius: 1,
    kFactor: 0.38,
    reliefShape: 'tear',
    reliefWidth: 0,
    reliefDepth: 1,
    density: 2.7,
  },
  {
    name: 'Copper 1 mm',
    material: 'copper',
    thickness: 1,
    bendRadius: 0.5,
    kFactor: 0.35,
    reliefShape: 'rectangular',
    reliefWidth: 0,
    reliefDepth: 1,
    density: 8.96,
  },
];

export function sheetMetalRuleOf(design: CadDesign): CadSheetMetalRule {
  return { ...DEFAULT_SHEET_METAL_RULE, ...(design.sheetMetalRule ?? {}) };
}

/** Neutral-axis arc length consumed by a bend. */
export function bendAllowance(
  angleDegrees: number,
  bendRadius: number,
  thickness: number,
  kFactor: number,
): number {
  return (Math.abs(angleDegrees) * Math.PI * (bendRadius + kFactor * thickness)) / 180;
}

/** Outside setback: tangent length from the mould-line intersection. */
export function bendSetback(angleDegrees: number, bendRadius: number, thickness: number): number {
  return (bendRadius + thickness) * Math.tan((Math.abs(angleDegrees) * Math.PI) / 360);
}

/** Bend deduction: 2 × setback − allowance. */
export function bendDeduction(
  angleDegrees: number,
  bendRadius: number,
  thickness: number,
  kFactor: number,
): number {
  return (
    2 * bendSetback(angleDegrees, bendRadius, thickness) -
    bendAllowance(angleDegrees, bendRadius, thickness, kFactor)
  );
}

export interface CadBendAllowanceRow {
  angle: number;
  allowance: number;
  deduction: number;
  setback: number;
}

/** Allowance/deduction table for the rule across bend angles. */
export function bendAllowanceTable(rule: CadSheetMetalRule): CadBendAllowanceRow[] {
  return [30, 45, 60, 90, 120, 135, 150, 180].map((angle) => ({
    angle,
    allowance: bendAllowance(angle, rule.bendRadius, rule.thickness, rule.kFactor),
    deduction: bendDeduction(angle, rule.bendRadius, rule.thickness, rule.kFactor),
    setback: bendSetback(angle, rule.bendRadius, rule.thickness),
  }));
}

/** Hem fold angle per hem type (degrees from the base plane). */
export const HEM_ANGLES = { closed: 180, open: 180, teardrop: 225, rolled: 270 } as const;

export interface CadFlatBend {
  featureId: string;
  edge: CadSheetEdge;
  angle: number;
  bendRadius: number;
  thickness: number;
  allowance: number;
  deduction: number;
  /** Developed length this bend + leg adds beyond the trimmed base. */
  developed: number;
  direction: 'up' | 'down';
  /** Bend tangent line in flat-pattern coordinates. */
  line: [[number, number], [number, number]];
}

export interface CadFlatPattern {
  rule: CadSheetMetalRule;
  /** Blank outline polygon (flat coordinates, mm). */
  outline: Array<[number, number]>;
  bends: CadFlatBend[];
  extents: { width: number; height: number };
  area: number;
  /** Blank mass in grams (area × thickness × density). */
  massGrams: number;
  warnings: string[];
  allowanceTable: CadBendAllowanceRow[];
  dxf: string;
  bendTableCsv: string;
}

export interface BendSpec {
  featureId: string;
  edge: CadSheetEdge;
  angle: number;
  bendRadius: number;
  thickness: number;
  legStraight: number;
  reliefWidth: number;
}

/** Sketch profile bounding box (the base flange footprint). */
export function sketchBounds(entities: CadSketchEntity[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const eat = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const entity of entities) {
    if (entity.type === 'circle') {
      eat(entity.cx - entity.r, entity.cy - entity.r);
      eat(entity.cx + entity.r, entity.cy + entity.r);
    } else {
      eat(entity.x1, entity.y1);
      eat(entity.x2, entity.y2);
      if (entity.type === 'arc') eat(entity.xm, entity.ym);
    }
  }
  if (!Number.isFinite(minX)) throw new Error('sketch has no entities for a flat pattern');
  return { minX, minY, maxX, maxY };
}

function profileDevelopedLength(profile: Array<[number, number]>): number {
  let developed = 0;
  for (let i = 1; i < profile.length; i++) {
    developed += Math.hypot(
      (profile[i]?.[0] ?? 0) - (profile[i - 1]?.[0] ?? 0),
      (profile[i]?.[1] ?? 0) - (profile[i - 1]?.[1] ?? 0),
    );
  }
  return developed;
}

function bendSpecsOf(design: CadDesign, rule: CadSheetMetalRule): BendSpec[] {
  const specs: BendSpec[] = [];
  for (const feature of design.features) {
    if (feature.kind === 'sketch' || feature.suppressed) continue;
    if (feature.kind === 'edgeFlange') {
      const bendRadius = feature.bendRadius ?? rule.bendRadius;
      for (const edge of feature.edges) {
        specs.push({
          featureId: feature.id,
          edge,
          angle: feature.angle ?? 90,
          bendRadius,
          thickness: feature.thickness ?? rule.thickness,
          legStraight: Math.max(feature.height - bendRadius, 0),
          reliefWidth: feature.reliefWidth ?? rule.reliefWidth,
        });
      }
    } else if (feature.kind === 'hem') {
      const bendRadius = feature.bendRadius ?? rule.bendRadius;
      specs.push({
        featureId: feature.id,
        edge: feature.edge,
        angle: HEM_ANGLES[feature.hemType],
        bendRadius,
        thickness: feature.thickness ?? rule.thickness,
        legStraight: feature.length,
        reliefWidth: feature.reliefWidth ?? rule.reliefWidth,
      });
    } else if (feature.kind === 'bend') {
      const bendRadius = feature.bendRadius ?? rule.bendRadius;
      const thickness = feature.thickness ?? rule.thickness;
      const angle = feature.angle ?? 90;
      specs.push({
        featureId: feature.id,
        edge: feature.edge,
        angle,
        bendRadius,
        thickness,
        legStraight: Math.max(
          feature.distanceFromEdge - bendAllowance(angle, bendRadius, thickness, rule.kFactor),
          0,
        ),
        reliefWidth: feature.reliefWidth ?? rule.reliefWidth,
      });
    } else if (feature.kind === 'contourFlange') {
      const developed = profileDevelopedLength(feature.profile);
      specs.push({
        featureId: feature.id,
        edge: feature.edge,
        angle: 90,
        bendRadius: rule.bendRadius,
        thickness: feature.thickness ?? rule.thickness,
        legStraight: developed,
        reliefWidth: feature.reliefWidth ?? rule.reliefWidth,
      });
    }
  }
  return specs;
}

/**
 * Flat pattern from the feature program: the base flange footprint
 * expanded on each bent side by the developed bend + leg length
 * (allowance + straight leg − the radius+thickness the folded base
 * already spans). Bend lines sit at the tangent lines; relief insets
 * shorten bend lines at their ends.
 */
export function sheetMetalFlatPattern(design: CadDesign): CadFlatPattern {
  const rule = sheetMetalRuleOf(design);
  const flange = design.features.find((f) => f.kind === 'flange' && !f.suppressed);
  const sketch =
    flange?.kind === 'flange'
      ? design.features.find((f) => f.kind === 'sketch' && f.id === flange.sketchId)
      : design.features.find((f) => f.kind === 'sketch');
  if (sketch?.kind !== 'sketch') {
    throw new Error('flat pattern needs a base flange sketch');
  }
  const base = sketchBounds(sketch.entities);
  const specs = bendSpecsOf(design, rule);
  const warnings: string[] = [];
  if (rule.kFactor < 0 || rule.kFactor > 1) {
    warnings.push(`K-factor ${rule.kFactor} is outside 0..1`);
  }
  if (rule.bendRadius < rule.thickness) {
    warnings.push(
      `bend radius ${rule.bendRadius} mm is below sheet thickness ${rule.thickness} mm — cracking risk`,
    );
  }

  const expansion: Record<CadSheetEdge, number> = { north: 0, south: 0, east: 0, west: 0 };
  const bends: CadFlatBend[] = specs.map((spec) => {
    const allowance = bendAllowance(spec.angle, spec.bendRadius, spec.thickness, rule.kFactor);
    const developed = allowance + spec.legStraight - (spec.bendRadius + spec.thickness);
    expansion[spec.edge] += Math.max(developed, 0);
    if (spec.legStraight + spec.bendRadius < 4 * spec.thickness) {
      warnings.push(
        `${spec.edge} flange height ${(spec.legStraight + spec.bendRadius).toFixed(1)} mm is below the 4× thickness minimum (${(4 * spec.thickness).toFixed(1)} mm)`,
      );
    }
    if (spec.reliefWidth > 0 && spec.reliefWidth < spec.thickness) {
      warnings.push(
        `${spec.edge} relief width ${spec.reliefWidth} mm is below sheet thickness ${spec.thickness} mm`,
      );
    }
    return {
      featureId: spec.featureId,
      edge: spec.edge,
      angle: spec.angle,
      bendRadius: spec.bendRadius,
      thickness: spec.thickness,
      allowance,
      deduction: bendDeduction(spec.angle, spec.bendRadius, spec.thickness, rule.kFactor),
      developed,
      direction: spec.angle >= 0 ? 'up' : 'down',
      line: [
        [0, 0],
        [0, 0],
      ] as [[number, number], [number, number]],
      reliefWidth: spec.reliefWidth,
    } as CadFlatBend & { reliefWidth: number };
  });

  const minX = base.minX - expansion.west;
  const maxX = base.maxX + expansion.east;
  const minY = base.minY - expansion.south;
  const maxY = base.maxY + expansion.north;
  const outline: Array<[number, number]> = [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
  // Bend tangent lines at the trimmed-base boundary of each bent side.
  for (const bend of bends as Array<CadFlatBend & { reliefWidth: number }>) {
    const inset = bend.reliefWidth;
    if (bend.edge === 'north') {
      bend.line = [
        [base.minX + inset, base.maxY - (bend.bendRadius + bend.thickness)],
        [base.maxX - inset, base.maxY - (bend.bendRadius + bend.thickness)],
      ];
    } else if (bend.edge === 'south') {
      bend.line = [
        [base.minX + inset, base.minY + bend.bendRadius + bend.thickness],
        [base.maxX - inset, base.minY + bend.bendRadius + bend.thickness],
      ];
    } else if (bend.edge === 'east') {
      bend.line = [
        [base.maxX - (bend.bendRadius + bend.thickness), base.minY + inset],
        [base.maxX - (bend.bendRadius + bend.thickness), base.maxY - inset],
      ];
    } else {
      bend.line = [
        [base.minX + bend.bendRadius + bend.thickness, base.minY + inset],
        [base.minX + bend.bendRadius + bend.thickness, base.maxY - inset],
      ];
    }
    delete (bend as { reliefWidth?: number }).reliefWidth;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const area = width * height;
  const pattern: CadFlatPattern = {
    rule,
    outline,
    bends,
    extents: { width, height },
    area,
    massGrams: (area * rule.thickness * rule.density) / 1000,
    warnings,
    allowanceTable: bendAllowanceTable(rule),
    dxf: '',
    bendTableCsv: '',
  };
  pattern.dxf = flatPatternDxf(pattern);
  pattern.bendTableCsv = bendTableCsv(pattern);
  return pattern;
}

/** DXF (R12 ASCII) with OUTLINE / BEND_UP / BEND_DOWN layers. */
export function flatPatternDxf(pattern: CadFlatPattern): string {
  const lines: string[] = ['0', 'SECTION', '2', 'ENTITIES'];
  const line = (layer: string, a: [number, number], b: [number, number]) => {
    lines.push(
      '0',
      'LINE',
      '8',
      layer,
      '10',
      a[0].toFixed(3),
      '20',
      a[1].toFixed(3),
      '30',
      '0',
      '11',
      b[0].toFixed(3),
      '21',
      b[1].toFixed(3),
      '31',
      '0',
    );
  };
  for (let i = 0; i < pattern.outline.length; i++) {
    line('OUTLINE', pattern.outline[i]!, pattern.outline[(i + 1) % pattern.outline.length]!);
  }
  for (const bend of pattern.bends) {
    line(bend.direction === 'up' ? 'BEND_UP' : 'BEND_DOWN', bend.line[0], bend.line[1]);
  }
  lines.push('0', 'ENDSEC', '0', 'EOF');
  return `${lines.join('\n')}\n`;
}

/** Bend table CSV: one row per bend. */
export function bendTableCsv(pattern: CadFlatPattern): string {
  const rows = [
    'edge,angle_deg,bend_radius_mm,thickness_mm,allowance_mm,deduction_mm,direction',
    ...pattern.bends.map((bend) =>
      [
        bend.edge,
        bend.angle,
        bend.bendRadius,
        bend.thickness,
        bend.allowance.toFixed(3),
        bend.deduction.toFixed(3),
        bend.direction,
      ].join(','),
    ),
  ];
  return `${rows.join('\n')}\n`;
}

export interface CadNestingResult {
  stockWidth: number;
  stockHeight: number;
  rotated: boolean;
  columns: number;
  rows: number;
  count: number;
  utilisationPercent: number;
  positions: Array<[number, number]>;
}

/** Grid nesting of identical blanks on a stock sheet (best of rotated). */
export function nestFlatPattern(
  pattern: CadFlatPattern,
  stockWidth: number,
  stockHeight: number,
  gap = 5,
): CadNestingResult {
  const fit = (w: number, h: number) => ({
    columns: Math.max(Math.floor((stockWidth + gap) / (w + gap)), 0),
    rows: Math.max(Math.floor((stockHeight + gap) / (h + gap)), 0),
  });
  const plain = fit(pattern.extents.width, pattern.extents.height);
  const turned = fit(pattern.extents.height, pattern.extents.width);
  const rotated = turned.columns * turned.rows > plain.columns * plain.rows;
  const { columns, rows } = rotated ? turned : plain;
  const w = rotated ? pattern.extents.height : pattern.extents.width;
  const h = rotated ? pattern.extents.width : pattern.extents.height;
  const positions: Array<[number, number]> = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      positions.push([column * (w + gap), row * (h + gap)]);
    }
  }
  return {
    stockWidth,
    stockHeight,
    rotated,
    columns,
    rows,
    count: columns * rows,
    utilisationPercent:
      stockWidth * stockHeight > 0
        ? (columns * rows * pattern.area * 100) / (stockWidth * stockHeight)
        : 0,
    positions,
  };
}
