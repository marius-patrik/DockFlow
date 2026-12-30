import type { CadDesign, CadFeature } from '../cad-types';
import { SKETCH_REFERENCE_FIELDS } from './history';

/**
 * Delete a feature and heal references to it: sketches lose a deleted
 * construction plane (back to XY), features built on a deleted sketch
 * are suppressed rather than dangling, groups/configurations/derive
 * lists drop the id, and the timeline marker shifts. Every heal is
 * reported so the UI can prompt with exactly what changed.
 */
export function deleteFeatureWithHealing(
  document: CadDesign,
  featureId: string,
): { document: CadDesign; healed: string[] } {
  const deleted = document.features.find((feature) => feature.id === featureId);
  if (!deleted) throw new Error(`unknown CAD feature ${featureId}`);
  const healed: string[] = [];
  const deletedIndex = document.features.findIndex((feature) => feature.id === featureId);
  const features = document.features
    .filter((feature) => feature.id !== featureId)
    .map((feature): CadFeature => {
      if (feature.kind === 'sketch' && feature.planeId === featureId) {
        healed.push(`${feature.name}: construction plane deleted, sketch back on XY`);
        return { ...feature, planeId: undefined };
      }
      if (feature.kind !== 'sketch') {
        for (const field of SKETCH_REFERENCE_FIELDS) {
          if ((feature as unknown as Record<string, unknown>)[field] === featureId) {
            healed.push(`${feature.name}: sketch deleted, feature suppressed`);
            return { ...feature, suppressed: true };
          }
        }
        if (
          (feature.kind === 'loft' || feature.kind === 'surfaceLoft') &&
          feature.sections.some((section) => section.sketchId === featureId)
        ) {
          healed.push(`${feature.name}: loft section sketch deleted, feature suppressed`);
          return { ...feature, suppressed: true };
        }
      }
      return feature;
    });
  return {
    healed,
    document: {
      ...document,
      features,
      timelineMarker:
        document.timelineMarker === undefined
          ? undefined
          : Math.max(0, document.timelineMarker - (deletedIndex < document.timelineMarker ? 1 : 0)),
      featureGroups: (document.featureGroups ?? []).map((group) => ({
        ...group,
        featureIds: group.featureIds.filter((id) => id !== featureId),
      })),
      configurations: (document.configurations ?? []).map((configuration) => ({
        ...configuration,
        suppressedFeatureIds: (configuration.suppressedFeatureIds ?? []).filter(
          (id) => id !== featureId,
        ),
      })),
      componentDefinitions: (document.componentDefinitions ?? []).map((definition) => ({
        ...definition,
        deriveFeatureIds: definition.deriveFeatureIds?.filter((id) => id !== featureId),
      })),
    },
  };
}
