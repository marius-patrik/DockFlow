import { PERFORMANCE_CATALOGUE } from './performance';
import { sceneStatistics } from './scene-statistics';
import type { BlenderPerformance, BlenderSceneDocument } from './scene-types';
import { simplifiedTriangles } from './simplified-triangles';

export function frameBudgetEstimate(document: BlenderSceneDocument, state: BlenderPerformance) {
  const stats = sceneStatistics(document);
  const { rawTriangles, simplifiedTriangles: tris } = simplifiedTriangles(document, state);
  const cost = PERFORMANCE_CATALOGUE.costModel;
  let drawCalls = stats.instancedDrawCalls;
  if (state.simplify.enabled && state.simplify.cullCameraFrustum) {
    drawCalls = Math.ceil(drawCalls * cost.frustumSurvival);
  }
  const estimate = (triangles: number, calls: number) =>
    cost.baseMs + (triangles / 100_000) * cost.msPer100kTriangles + calls * cost.msPerDrawCall;
  const frameMs = estimate(tris, drawCalls);
  const budgetMs = 1000 / state.frameBudget.targetFps;
  return {
    targetFps: state.frameBudget.targetFps,
    budgetMs: Math.round(budgetMs * 100) / 100,
    referenceTriangles: state.frameBudget.referenceTriangles,
    rawTriangles,
    triangles: tris,
    drawCalls,
    naiveDrawCalls: stats.naiveDrawCalls,
    estimatedFrameMs: Math.round(frameMs * 100) / 100,
    estimatedFps: frameMs > 0 ? Math.round(1000 / frameMs) : 0,
    withinBudget: frameMs <= budgetMs,
    referenceFrameMs:
      Math.round(estimate(state.frameBudget.referenceTriangles, drawCalls) * 100) / 100,
  };
}
