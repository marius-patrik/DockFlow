/** Rendering & Compositor engine (slice 33, §15): settings model,
 * render plan, colour-management transforms, compositor graph
 * evaluation over RGBA float buffers, job queue, freestyle SVG.
 * Pure + shared client/server; edits run server-side. */

export { applyRenderOperator } from './rendering/apply-render-operator';
export { applyViewTransform } from './rendering/apply-view-transform';
export { COMPOSITOR_CATALOGUE } from './rendering/compositor-catalogue';
export { evaluateCompositor } from './rendering/evaluate-compositor';
export { freestyleSvg } from './rendering/freestyle-svg';
export { normalizeRender } from './rendering/normalize-render';
export type { RenderOperator } from './rendering/render-catalogue';
export { RENDER_CATALOGUE } from './rendering/render-catalogue';
export type { RenderOperatorOptions } from './rendering/render-operator-types';
export { renderOutputPath } from './rendering/render-output-path';
export { renderPlan } from './rendering/render-plan';
