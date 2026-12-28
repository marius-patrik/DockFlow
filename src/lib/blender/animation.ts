/** Animation engine (slice 31, §13): F-curves, actions, NLA, drivers,
 * markers, shape keys, keying sets, bake. Pure + deterministic;
 * contract docs/plans/blender-animation.md. */

/** Split into declaration parts under ./animation/ so no single file is a god-file. */
export {
  ANIMATION_CATALOGUE,
  defaultAnimation,
  normalizeAnimation,
  easeValue,
  evaluateCurve,
  BUILTIN_KEYING_SETS,
  evaluateExpression,
  evaluateAnimation,
} from './animation/part-01';
export type { AnimationEvaluation } from './animation/part-01';
export { applyAnimationOperator } from './animation/part-02';
export type { AnimationOperator, AnimationOperatorOptions } from './animation/part-02';
