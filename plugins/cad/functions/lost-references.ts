import type { CadDesign, CadFeature } from '../cad-types';
import { type CadLostReference, REFERENCE_FIELDS } from './history-depth';

/** Dangling sketch/plane/section/host references (topo naming). */
export function lostReferences(design: CadDesign): CadLostReference[] {
  const known = new Set(design.features.map((feature) => feature.id));
  const lost: CadLostReference[] = [];
  const check = (feature: CadFeature, field: string, id: unknown) => {
    if (typeof id === 'string' && id && !known.has(id)) {
      lost.push({ featureId: feature.id, featureName: feature.name, field, missingId: id });
    }
  };
  for (const feature of design.features) {
    const record = feature as unknown as Record<string, unknown>;
    for (const field of REFERENCE_FIELDS) check(feature, field, record[field]);
    const host = record.host as { planeId?: unknown } | undefined;
    if (host) check(feature, 'host.planeId', host.planeId);
    const sections = record.sections as Array<{ sketchId?: unknown }> | undefined;
    sections?.forEach((section, index) => {
      check(feature, `sections.${index}.sketchId`, section.sketchId);
    });
  }
  return lost;
}
