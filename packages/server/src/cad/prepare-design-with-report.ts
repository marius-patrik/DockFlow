import { applyCadHistory } from '@dockflow/plugin-cad/functions/apply-cad-history';
import { resolveDesignParameters } from '@dockflow/plugin-cad/functions/resolve-design-parameters';
import { resolveHolePlan } from '@dockflow/plugin-cad/functions/resolve-hole-plan';
import { resolveThread } from '@dockflow/plugin-cad/functions/resolve-thread';
import { solveSketch } from '@dockflow/plugin-cad/functions/solve-sketch';
import type { CadConstraint, CadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import { TRPCError } from '@trpc/server';
import { type PreparedDesign } from './shared';

/**
 * Recompute pipeline: active configuration + timeline marker (§9),
 * parameter/expression resolution, sketch solves. Warnings (stale
 * configuration references, redundant constraints) and rolled-back
 * features ride along for the recompute result.
 */
export function prepareDesignWithReport(document: CadDesign): PreparedDesign {
  const history = applyCadHistory(document);
  let resolved: CadDesign;
  try {
    resolved = resolveDesignParameters(history.document);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD parameter error',
    });
  }
  const warningFeatureIds: PreparedDesign['warningFeatureIds'] = [];
  const solveFeatures = (features: CadDesign['features']) =>
    features.map((feature) => {
      // Hole/thread catalogue resolution stamps (§4): the kernel
      // stays table-free and cuts resolved centres/diameters.
      if (feature.kind === 'hole') {
        const plan = resolveHolePlan(feature);
        return {
          ...feature,
          resolvedDiameter: plan.diameter,
          resolvedCentres: plan.centres,
          resolvedDepthType: plan.depthType,
        };
      }
      if (feature.kind === 'thread') {
        const resolved = resolveThread(feature.thread);
        return {
          ...feature,
          resolvedNominal: resolved.nominal,
          resolvedPitch: resolved.pitch,
          resolvedMinor: resolved.minor,
        };
      }
      if (feature.kind !== 'sketch' || !feature.constraints?.length) return feature;
      const result = solveSketch(feature.entities, feature.constraints as CadConstraint[]);
      if (!result.solved) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Sketch ${feature.name} has conflicting constraints: ${result.conflictingConstraintIds.join(', ')}`,
        });
      }
      if (result.redundantConstraintIds.length > 0) {
        warningFeatureIds.push({
          featureId: feature.id,
          message: `redundant constraints: ${result.redundantConstraintIds.join(', ')}`,
        });
      }
      return { ...feature, entities: result.entities };
    });
  return {
    warnings: history.warnings,
    rolledBackFeatureIds: history.rolledBackFeatureIds,
    warningFeatureIds,
    document: {
      ...resolved,
      features: solveFeatures(resolved.features),
      componentDefinitions: resolved.componentDefinitions?.map((definition) => ({
        ...definition,
        features: definition.features ? solveFeatures(definition.features) : undefined,
      })),
    },
  };
}
