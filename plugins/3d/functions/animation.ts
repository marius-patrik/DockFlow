/** Animation engine (slice 31, §13): F-curves, actions, NLA, drivers,
 * markers, shape keys, keying sets, bake. Pure + deterministic;
 * contract .agents/requirements/blender-animation.md. */

export { ANIMATION_CATALOGUE, BUILTIN_KEYING_SETS } from './animation/animation-catalogue';
export type {
  AnimationOperator,
  AnimationOperatorOptions,
} from './animation/apply-animation-operator';
export { applyAnimationOperator } from './animation/apply-animation-operator';
export { easeValue } from './animation/ease-value';
export { evaluateAnimation } from './animation/evaluate-animation';
export { evaluateCurve } from './animation/evaluate-curve';
export { evaluateExpression } from './animation/evaluate-expression';
export { normalizeAnimation } from './animation/normalize-animation';
