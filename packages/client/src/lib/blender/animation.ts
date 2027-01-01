/** Animation engine (slice 31, §13): F-curves, actions, NLA, drivers,
 * markers, shape keys, keying sets, bake. Pure + deterministic;
 * contract .agents/requirements/blender-animation.md. */

/** Split into declaration parts under ./animation/ so no single file is a god-file. */
export {
  ANIMATION_CATALOGUE,
  BUILTIN_KEYING_SETS,
  easeValue,
  evaluateAnimation,
  evaluateCurve,
  evaluateExpression,
  normalizeAnimation,
} from '@dockflow/plugin-3d/functions/animation/part-01';
export type {
  AnimationOperator,
  AnimationOperatorOptions,
} from '@dockflow/plugin-3d/functions/animation/part-02';
export { applyAnimationOperator } from '@dockflow/plugin-3d/functions/animation/part-02';
