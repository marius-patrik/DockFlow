/** Animation engine (slice 31, §13): F-curves, actions, NLA, drivers,
 * markers, shape keys, keying sets, bake. Pure + deterministic;
 * contract docs/plans/blender-animation.md. */

export type { AnimationEvaluation } from './animation/part-01';
/** Split into declaration parts under ./animation/ so no single file is a god-file. */
export {
  ANIMATION_CATALOGUE,
  BUILTIN_KEYING_SETS,
  defaultAnimation,
  easeValue,
  evaluateAnimation,
  evaluateCurve,
  evaluateExpression,
  normalizeAnimation,
} from './animation/part-01';
export type { AnimationOperator, AnimationOperatorOptions } from './animation/part-02';
export { applyAnimationOperator } from './animation/part-02';
