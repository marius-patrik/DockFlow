/** Rendering & Compositor engine (slice 33, §15): settings model,
 * render plan, colour-management transforms, compositor graph
 * evaluation over RGBA float buffers, job queue, freestyle SVG.
 * Pure + shared client/server; edits run server-side. */

/** Split into declaration parts under ./rendering/ so no single file is a god-file. */
export { RENDER_CATALOGUE, defaultRenderSettings } from './rendering/part-01';
export type { RenderOperator } from './rendering/part-01';
export { normalizeRender, renderOutputPath, renderPlan } from './rendering/part-02';
export type { RenderPlan } from './rendering/part-02';
export { applyViewTransform, metadataStamp, COMPOSITOR_CATALOGUE } from './rendering/part-03';
export type {
  CompositorNodeSpec,
  CompositorBuffer,
  CompositorEvaluation,
} from './rendering/part-03';
export { evaluateCompositor, freestyleSvg, applyRenderOperator } from './rendering/part-04';
export type { RenderOperatorOptions, RenderOperatorResult } from './rendering/part-04';
