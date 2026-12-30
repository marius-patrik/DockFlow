import type { CadDesign, CadSheetEdge, CadSheetMetalRule } from '../cad-types';
import { bendAllowance } from './bend-allowance';
import { bendAllowanceTable } from './bend-allowance-table';
import { bendDeduction } from './bend-deduction';
import { bendTableCsv } from './bend-table-csv';
import { flatPatternDxf } from './flat-pattern-dxf';
import { type BendSpec, type CadFlatBend, type CadFlatPattern, HEM_ANGLES } from './sheet-metal';
import { profileDevelopedLength } from './sheet-metal-profile-developed-length';
import { sheetMetalRuleOf } from './sheet-metal-rule-of';
import { sketchBounds } from './sketch-bounds';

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
