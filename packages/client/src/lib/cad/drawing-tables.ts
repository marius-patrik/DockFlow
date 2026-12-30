import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type {
  CadDesign,
  CadDrawing,
  CadDrawingDimension,
  CadHoleFeature,
  CadRecomputeResult,
} from '../cad-types';
import type { DrawingBendRow, DrawingBomRow, DrawingHoleRow } from './drawings';
import { findMaterial } from './materials';
import { sheetMetalFlatPattern } from './sheet-metal';

/**
 * Drawing tables + tolerance data (Fusion parity §14): hole callouts
 * and hole table, bend table, BOM (structured / parts-only, grouped,
 * sorted), balloon renumbering, ISO fit deviations, ISO 2768 general
 * tolerances and dimension tolerance text.
 */

export function holeFeatures(design: CadDesign): CadHoleFeature[] {
  return design.features.filter(
    (feature): feature is CadHoleFeature => feature.kind === 'hole' && !feature.suppressed,
  );
}

export function holeCallout(hole: CadHoleFeature): string {
  const parts = [
    `⌀${hole.diameter.toFixed(2)}`,
    hole.throughAll ? 'THRU' : `↧${hole.depth.toFixed(2)}`,
  ];
  if (hole.holeType === 'counterbore' && hole.counterboreDiameter)
    parts.push(
      `⌴⌀${hole.counterboreDiameter.toFixed(2)} ↧${(hole.counterboreDepth ?? 0).toFixed(2)}`,
    );
  if (hole.holeType === 'countersink' && hole.countersinkDiameter)
    parts.push(
      `⌵⌀${hole.countersinkDiameter.toFixed(2)} × ${(hole.countersinkAngle ?? 82).toFixed(0)}°`,
    );
  if (hole.holeType === 'spotface' && hole.counterboreDiameter)
    parts.push(`spotface ⌀${hole.counterboreDiameter.toFixed(2)}`);
  return parts.join(' ');
}

export function drawingHoleRows(design: CadDesign): DrawingHoleRow[] {
  return holeFeatures(design).map((hole, index) => ({
    tag: `H${index + 1}`,
    featureId: hole.id,
    xMm: hole.position[0],
    yMm: hole.position[1],
    diameterMm: hole.diameter,
    depthMm: hole.throughAll ? 'through' : hole.depth,
    type: hole.holeType,
    callout: holeCallout(hole),
  }));
}

export function drawingBendRows(design: CadDesign): DrawingBendRow[] {
  try {
    return sheetMetalFlatPattern(design).bends.map((bend, index) => ({
      bend: index + 1,
      edge: bend.edge,
      angleDeg: bend.angle,
      radiusMm: bend.bendRadius,
      allowanceMm: bend.allowance,
      deductionMm: bend.deduction,
      direction: bend.direction,
    }));
  } catch (error) {
    ignoreCaughtError(
      'compute bend table',
      error,
      'a design without a sheet-metal flange sketch has an empty bend table',
    );
    return [];
  }
}

export function drawingBomRows(
  design: CadDesign,
  result: CadRecomputeResult,
  drawing: CadDrawing,
): DrawingBomRow[] {
  const definitions = new Map((design.componentDefinitions ?? []).map((d) => [d.id, d]));
  const instances = (design.components ?? []).filter((c) => !c.suppressed && !c.phantom);
  const resultByInstance = new Map(
    (result.assembly?.instances ?? []).map((instance) => [instance.instanceId, instance]),
  );
  const materialName = (instanceId: string) =>
    findMaterial(design, design.componentMaterialIds?.[instanceId] ?? design.bodyMaterialId)
      ?.name ?? '—';
  const massOf = (instanceId: string): number | null => {
    const instance = resultByInstance.get(instanceId);
    const material = findMaterial(
      design,
      design.componentMaterialIds?.[instanceId] ?? design.bodyMaterialId,
    );
    if (!instance || !material) return null;
    return (instance.mass.volume / 1000) * material.density;
  };
  const levelOf = (instanceId: string): number => {
    let level = 0;
    let current = instances.find((c) => c.id === instanceId);
    const seen = new Set<string>();
    while (current?.parentId && !seen.has(current.id)) {
      seen.add(current.id);
      level++;
      current = instances.find((c) => c.id === current?.parentId);
    }
    return level;
  };
  const config = design.configurations?.find((c) => c.id === design.activeConfigurationId);
  let rows: DrawingBomRow[];
  if (instances.length === 0) {
    const material = findMaterial(design, design.bodyMaterialId);
    rows = [
      {
        item: 1,
        level: 0,
        instanceId: null,
        definitionId: 'body',
        partNumber: config?.partNumber ?? drawing.properties?.partNumber ?? '—',
        description: drawing.properties?.title ?? drawing.name,
        material: material?.name ?? '—',
        quantity: 1,
        massGrams: material ? (result.mass.volume / 1000) * material.density : null,
      },
    ];
  } else if (drawing.tables?.bom?.mode === 'structured') {
    rows = instances.map((instance, index) => ({
      item: index + 1,
      level: levelOf(instance.id),
      instanceId: instance.id,
      definitionId: instance.definitionId,
      partNumber: instance.definitionId,
      description: definitions.get(instance.definitionId)?.name ?? instance.name,
      material: materialName(instance.id),
      quantity: 1,
      massGrams: massOf(instance.id),
    }));
  } else {
    const grouped = new Map<string, DrawingBomRow>();
    for (const instance of instances) {
      const existing = grouped.get(instance.definitionId);
      const mass = massOf(instance.id);
      if (existing) {
        existing.quantity++;
        if (mass !== null) existing.massGrams = (existing.massGrams ?? 0) + mass;
      } else {
        grouped.set(instance.definitionId, {
          item: grouped.size + 1,
          level: 0,
          instanceId: instance.id,
          definitionId: instance.definitionId,
          partNumber: instance.definitionId,
          description: definitions.get(instance.definitionId)?.name ?? instance.name,
          material: materialName(instance.id),
          quantity: 1,
          massGrams: mass,
        });
      }
    }
    rows = [...grouped.values()];
  }
  const sort = drawing.tables?.bom?.sort ?? 'item';
  if (sort === 'name') rows.sort((a, b) => a.description.localeCompare(b.description));
  if (sort === 'quantity') rows.sort((a, b) => b.quantity - a.quantity);
  if (sort === 'mass') rows.sort((a, b) => (b.massGrams ?? 0) - (a.massGrams ?? 0));
  if (drawing.tables?.bom?.groupBy === 'material')
    rows.sort((a, b) => a.material.localeCompare(b.material) || a.item - b.item);
  if (drawing.tables?.bom?.groupBy === 'definition')
    rows.sort((a, b) => a.definitionId.localeCompare(b.definitionId) || a.item - b.item);
  rows.forEach((row, index) => {
    row.item = index + 1;
  });
  return rows;
}

/** Renumber balloon annotations to match BOM item order. */
export function renumberBalloons(drawing: CadDrawing, bom: DrawingBomRow[]): CadDrawing {
  const byInstance = new Map(
    bom.filter((r) => r.instanceId).map((r) => [r.instanceId as string, r.item]),
  );
  return {
    ...drawing,
    annotations: drawing.annotations.map((annotation) => {
      if (annotation.kind !== 'balloon') return annotation;
      const item =
        (annotation.instanceId ? byInstance.get(annotation.instanceId) : undefined) ??
        annotation.bomItem;
      return item === undefined ? annotation : { ...annotation, bomItem: item };
    }),
  };
}

/** ISO fit deviations (µm) for common classes by nominal range. */
export function fitDeviations(
  nominalMm: number,
  fitClass: string,
): { hole: [number, number]; shaft: [number, number] } | null {
  const match = fitClass.trim().match(/^([A-Z])(\d+)\/([a-z])(\d+)$/);
  if (!match) return null;
  const ranges: [[number, number, number], ...Array<[number, number, number]>] = [
    // [max nominal, IT7 µm, g6 upper deviation µm]
    [3, 10, -2],
    [6, 12, -4],
    [10, 15, -5],
    [18, 18, -6],
    [30, 21, -7],
    [50, 25, -9],
    [80, 30, -10],
    [120, 35, -12],
    [180, 40, -14],
    [250, 46, -15],
    [315, 52, -17],
    [400, 57, -18],
    [500, 63, -20],
  ];
  const range = ranges.find(([max]) => nominalMm <= max) ?? ranges[ranges.length - 1]!;
  const it7 = range[1];
  const gradeScale: Record<string, number> = { '5': 0.4, '6': 0.63, '7': 1, '8': 1.6, '9': 2.5 };
  const holeGrade = gradeScale[match[2] ?? ''] ?? 1;
  const shaftGrade = gradeScale[match[4] ?? ''] ?? 0.63;
  const holeTolerance = it7 * holeGrade;
  const shaftTolerance = it7 * shaftGrade;
  const hole: [number, number] =
    match[1] === 'H'
      ? [0, holeTolerance]
      : match[1] === 'G'
        ? [Math.abs(range[2]), Math.abs(range[2]) + holeTolerance]
        : [0, holeTolerance];
  const shaftUpper =
    match[3] === 'g'
      ? range[2]
      : match[3] === 'h'
        ? 0
        : match[3] === 'k'
          ? Math.abs(range[2]) / 2
          : range[2];
  const shaft: [number, number] = [shaftUpper - shaftTolerance, shaftUpper];
  return { hole, shaft };
}

export function generalToleranceMm(
  nominalMm: number,
  toleranceClass: CadDrawing['generalTolerance'],
): number {
  // ISO 2768 linear deviations by nominal range.
  const table: Record<NonNullable<CadDrawing['generalTolerance']>, Array<[number, number]>> = {
    fine: [
      [3, 0.05],
      [6, 0.05],
      [30, 0.1],
      [120, 0.15],
      [400, 0.2],
      [1000, 0.3],
      [2000, 0.5],
    ],
    medium: [
      [3, 0.1],
      [6, 0.1],
      [30, 0.2],
      [120, 0.3],
      [400, 0.5],
      [1000, 0.8],
      [2000, 1.2],
    ],
    coarse: [
      [3, 0.2],
      [6, 0.3],
      [30, 0.5],
      [120, 0.8],
      [400, 1.2],
      [1000, 2],
      [2000, 3],
    ],
    'very-coarse': [
      [3, 0.5],
      [6, 0.5],
      [30, 1],
      [120, 1.5],
      [400, 2.5],
      [1000, 4],
      [2000, 6],
    ],
  };
  const rows = table[toleranceClass ?? 'medium'];
  return (rows.find(([max]) => nominalMm <= max) ?? rows[rows.length - 1]!)[1];
}

export function toleranceText(dimension: CadDrawingDimension, valueMm: number): string {
  const tolerance = dimension.tolerance;
  if (!tolerance || tolerance.mode === 'none') return '';
  if (tolerance.mode === 'symmetric') return ` ±${(tolerance.plusMm ?? 0).toFixed(2)}`;
  if (tolerance.mode === 'deviation')
    return ` +${(tolerance.plusMm ?? 0).toFixed(2)}/−${(tolerance.minusMm ?? 0).toFixed(2)}`;
  if (tolerance.mode === 'limits')
    return ` [${(tolerance.lowerMm ?? valueMm).toFixed(2)}–${(tolerance.upperMm ?? valueMm).toFixed(2)}]`;
  if (tolerance.mode === 'fit' && tolerance.fitClass) {
    const deviations = fitDeviations(valueMm, tolerance.fitClass);
    if (!deviations) return ` ${tolerance.fitClass}`;
    return ` ${tolerance.fitClass} (${(deviations.hole[0] / 1000).toFixed(3)}/${(deviations.hole[1] / 1000).toFixed(3)})`;
  }
  return '';
}
