import { depsgraphPlan } from './depsgraph-plan';
import { deterministicHash } from './deterministic-hash';
import { frameBudgetEstimate } from './frame-budget-estimate';
import { jobSchedule } from './job-schedule';
import { normalizePerformance } from './normalize-performance';
import { type DepsgraphChangeKind, PERFORMANCE_CATALOGUE } from './performance';
import { progressiveLoadPlan } from './progressive-load-plan';
import { sceneStatistics } from './scene-statistics';
import type { BlenderSceneDocument } from './scene-types';
import { simplifyPlan } from './simplify-plan';
import { streamingPlan } from './streaming-plan';
import { textureCachePlan } from './texture-cache-plan';
import { undoReadout } from './undo-readout';

export function performanceReadout(
  document: BlenderSceneDocument,
  options: {
    changedIds?: string[] | undefined;
    changeKind?: DepsgraphChangeKind | undefined;
    webgpuAvailable?: boolean | undefined;
  } = {},
) {
  const state = normalizePerformance(document);
  const resolvedRenderer =
    state.renderer.path === 'auto'
      ? options.webgpuAvailable
        ? 'webgpu'
        : 'webgl2'
      : state.renderer.path;
  return {
    statistics: sceneStatistics(document),
    frameBudget: frameBudgetEstimate(document, state),
    simplify: simplifyPlan(document, state),
    streaming: streamingPlan(document, state),
    load: progressiveLoadPlan(document, state),
    depsgraph: depsgraphPlan(
      document,
      state,
      options.changedIds ?? (document.objects ?? []).slice(0, 1).map((o) => o.id),
      options.changeKind ?? 'transform',
    ),
    undo: undoReadout(state),
    jobs: jobSchedule(state),
    textureCache: textureCachePlan(document, state),
    hash: deterministicHash(document, state),
    renderer: {
      path: state.renderer.path,
      resolved: resolvedRenderer,
      panelLazyLoad: state.renderer.panelLazyLoad,
      panelChunkBudgetKb: state.renderer.panelChunkBudgetKb,
      features: PERFORMANCE_CATALOGUE.rendererFeatures,
    },
    save: state.save,
    collaboration: {
      presenceEnabled: state.collaboration.presenceEnabled,
      remoteSelection: state.collaboration.remoteSelection,
      conflictStrategy: state.collaboration.conflictStrategy,
      presence: state.collaboration.presence,
    },
  };
}
