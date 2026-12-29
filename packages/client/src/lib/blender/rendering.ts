/** Rendering & Compositor engine (slice 33, §15): settings model,
 * render plan, colour-management transforms, compositor graph
 * evaluation over RGBA float buffers, job queue, freestyle SVG.
 * Pure + shared client/server; edits run server-side. */

export type { RenderOperator } from './rendering/part-01';
/** Split into declaration parts under ./rendering/ so no single file is a god-file. */
export { RENDER_CATALOGUE } from './rendering/part-01';

export {
  normalizeRender,
  renderOutputPath,
  renderPlan,
} from './rendering/part-02';

export {
  applyViewTransform,
  COMPOSITOR_CATALOGUE,
} from './rendering/part-03';
export type { RenderOperatorOptions } from './rendering/part-04';
export {
  applyRenderOperator,
  evaluateCompositor,
  freestyleSvg,
} from './rendering/part-04';
