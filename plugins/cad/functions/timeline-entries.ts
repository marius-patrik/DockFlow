import type { CadDesign } from '../cad-types';
import type { CadTimelineEntry } from './history-depth';

/**
 * Timeline for the root component or one component instance:
 * sketch ownership plus definition derive lists scope the features;
 * base feature heads the list, captures interleave at their index.
 */
export function timelineEntries(design: CadDesign, componentId?: string): CadTimelineEntry[] {
  const instance = componentId
    ? (design.components ?? []).find((entry) => entry.id === componentId)
    : undefined;
  if (componentId && !instance) throw new Error(`unknown CAD component ${componentId}`);
  const definition = instance
    ? (design.componentDefinitions ?? []).find((entry) => entry.id === instance.definitionId)
    : undefined;
  const derived = new Set(definition?.deriveFeatureIds ?? []);
  const entries: CadTimelineEntry[] = [];
  if (design.baseFeature && !componentId) {
    entries.push({
      kind: 'base',
      id: design.baseFeature.id,
      name: design.baseFeature.name,
      index: -1,
    });
  }
  design.features.forEach((feature, index) => {
    const owned = feature.componentId;
    const inScope = componentId
      ? owned === componentId || derived.has(feature.id)
      : owned === undefined;
    if (inScope) {
      entries.push({
        kind: 'feature',
        id: feature.id,
        name: feature.name,
        index,
        featureKind: feature.kind,
        suppressed: feature.kind !== 'sketch' ? feature.suppressed : undefined,
      });
    }
  });
  for (const capture of design.capturedPositions ?? []) {
    if (componentId && capture.instanceId !== componentId) continue;
    entries.push({ kind: 'capture', id: capture.id, name: capture.name, index: capture.atIndex });
  }
  return entries.sort((a, b) => a.index - b.index || (a.kind === 'capture' ? 1 : -1));
}
