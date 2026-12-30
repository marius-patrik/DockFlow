import type { CadDesign, CadDrawing, CadRecomputeResult } from '../cad-types';
import type { DrawingBomRow } from './drawings';
import { findMaterial } from './find-material';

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
