import type { CadDesign, CadFeature } from '../cad-types';

/** Re-pick a lost reference to an existing feature. */
export function repairReference(
  design: CadDesign,
  featureId: string,
  field: string,
  newId: string,
): { document: CadDesign; repaired: string } {
  if (!design.features.some((feature) => feature.id === newId)) {
    throw new Error(`repair target ${newId} is not an existing feature`);
  }
  const feature = design.features.find((entry) => entry.id === featureId);
  if (!feature) throw new Error(`unknown CAD feature ${featureId}`);
  const next = structuredClone(feature) as unknown as Record<string, unknown>;
  const parts = field.split('.');
  let cursor: Record<string, unknown> = next;
  for (const part of parts.slice(0, -1)) {
    const child = Array.isArray(cursor)
      ? (cursor as unknown as unknown[])[Number(part)]
      : cursor[part];
    if (!child || typeof child !== 'object') {
      throw new Error(`${feature.name}: no reference field ${field}`);
    }
    cursor = child as Record<string, unknown>;
  }
  const leaf = parts[parts.length - 1] ?? '';
  if (typeof cursor[leaf] !== 'string') {
    throw new Error(`${feature.name}: no reference field ${field}`);
  }
  const missingId = cursor[leaf] as string;
  cursor[leaf] = newId;
  return {
    repaired: `${feature.name}.${field}: ${missingId} → ${newId}`,
    document: {
      ...design,
      features: design.features.map((entry) =>
        entry.id === featureId ? (next as unknown as CadFeature) : entry,
      ),
    },
  };
}
