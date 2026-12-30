import type { CadDesign } from '../../cad-types';
import type { CadAssemblyEvaluation } from '../assembly';
import { findMaterial } from '../find-material';
import { massGrams } from '../mass-grams';
import type { CadExportBody } from './part-01';
import type { CadBomRow } from './part-02';

/**
 * BOM rows from the assembly evaluation + per-instance kernel mass:
 * one row per definition (quantity aggregated, phantom excluded by
 * the evaluation), root body first when present.
 */
export function bomRows(
  design: CadDesign,
  evaluation: CadAssemblyEvaluation | null,
  bodies: CadExportBody[],
): CadBomRow[] {
  const rows: CadBomRow[] = [];
  const byId = new Map(bodies.map((body) => [body.id, body]));
  const root = byId.get('__root__');
  const push = (
    name: string,
    definitionId: string,
    quantity: number,
    body: CadExportBody | undefined,
    partNumber: string,
  ) => {
    const material = body?.materialId ? findMaterial(design, body.materialId) : null;
    const massEach = body ? massGrams(body.mass.volume, material) : null;
    rows.push({
      item: rows.length + 1,
      partNumber,
      name,
      definitionId,
      quantity,
      material: body?.materialName ?? '',
      volumeEachMm3: body?.mass.volume ?? 0,
      massEachGrams: massEach,
      massTotalGrams: massEach === null ? null : massEach * quantity,
    });
  };
  if (root) {
    push(root.name, '__root__', 1, root, design.documentMeta?.partNumber || '');
  }
  for (const entry of evaluation?.bom ?? []) {
    const instance = (design.components ?? []).find(
      (component) => component.definitionId === entry.definitionId && !component.phantom,
    );
    push(
      entry.name,
      entry.definitionId,
      entry.quantity,
      instance ? byId.get(instance.id) : undefined,
      '',
    );
  }
  if (rows.length === 0 && bodies.length > 0) {
    for (const body of bodies) push(body.name, body.definitionId, 1, body, '');
  }
  return rows;
}
