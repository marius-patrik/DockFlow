import type { CadDesign } from '../cad-types';
import { featureDependencies } from './feature-dependencies';

/**
 * Move a feature to a new timeline index, dependency-checked: every
 * dependency must stay before it and every dependent after it.
 * Blocked moves throw naming each blocker.
 */
export function reorderFeature(
  design: CadDesign,
  featureId: string,
  toIndex: number,
): { document: CadDesign; warnings: string[] } {
  const from = design.features.findIndex((feature) => feature.id === featureId);
  if (from < 0) throw new Error(`unknown CAD feature ${featureId}`);
  const target = Math.max(0, Math.min(toIndex, design.features.length - 1));
  const features = [...design.features];
  const moved = features.splice(from, 1)[0]!;
  features.splice(target, 0, moved);
  const position = new Map(features.map((feature, index) => [feature.id, index]));
  const dependencies = featureDependencies(design);
  const blockers: string[] = [];
  for (const dependencyId of dependencies[featureId] ?? []) {
    if ((position.get(dependencyId) ?? 0) > target) {
      const name = design.features.find((f) => f.id === dependencyId)?.name;
      blockers.push(`${moved.name} depends on ${name ?? dependencyId}, which would come after it`);
    }
  }
  for (const feature of design.features) {
    if (feature.id === featureId) continue;
    if (
      (dependencies[feature.id] ?? []).includes(featureId) &&
      (position.get(feature.id) ?? 0) < target
    ) {
      blockers.push(`${feature.name} depends on ${moved.name}, which would come after it`);
    }
  }
  if (blockers.length > 0) throw new Error(blockers.join('; '));
  return {
    document: {
      ...design,
      features,
      timelineMarker:
        design.timelineMarker === undefined
          ? undefined
          : Math.max(0, Math.min(design.timelineMarker, features.length)),
    },
    warnings: [],
  };
}
