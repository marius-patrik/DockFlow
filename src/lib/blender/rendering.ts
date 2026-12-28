/** Rendering & Compositor engine (slice 33, §15): settings model,
 * render plan, colour-management transforms, compositor graph
 * evaluation over RGBA float buffers, job queue, freestyle SVG.
 * Pure + shared client/server; edits run server-side. */

export type { RenderOperator } from './rendering/part-01';
/** Split into declaration parts under ./rendering/ so no single file is a god-file. */
export { defaultRenderSettings, RENDER_CATALOGUE } from './rendering/part-01';
export type { RenderPlan } from './rendering/part-02';
export { normalizeRender, renderOutputPath, renderPlan } from './rendering/part-02';
export type {
  CompositorBuffer,
  CompositorEvaluation,
  CompositorNodeSpec,
} from './rendering/part-03';
export { applyViewTransform, COMPOSITOR_CATALOGUE, metadataStamp } from './rendering/part-03';
export type { RenderOperatorOptions, RenderOperatorResult } from './rendering/part-04';
export { applyRenderOperator, evaluateCompositor, freestyleSvg } from './rendering/part-04';
