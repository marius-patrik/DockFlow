/** Animations engine (slice 17, §7): full entrance/emphasis/exit/
 * motion-path catalogue, multiple effects per object, click-group
 * sequencing, Animation Pane model, playback CSS plan, painter and
 * copy ops, motion-path geometry. Pure and junk-tolerant. */

export { addAnimation } from './slide-animations/add-animation';
export { animationPane } from './slide-animations/animation-pane';
export { animationSummary } from './slide-animations/animation-summary';
export { animationTags } from './slide-animations/animation-tags';
export { animationTimingSummary } from './slide-animations/animation-timing-summary';
export { animationUnits } from './slide-animations/animation-units';
export { animationsCatalogue } from './slide-animations/animations-catalogue';
export { changeAnimation } from './slide-animations/change-animation';
export { clickStepCount } from './slide-animations/click-step-count';
export { copyAnimationsToSlide } from './slide-animations/copy-animations-to-slide';
export { editMotionPath } from './slide-animations/edit-motion-path';
export { effectiveAnimations } from './slide-animations/effective-animations';
export { motionPathLengthIn } from './slide-animations/motion-path-length-in';
export { motionPathSvg } from './slide-animations/motion-path-svg';
export { newAnimationEntry } from './slide-animations/new-animation-entry';
export { normalizeAnimationEntry } from './slide-animations/normalize-animation-entry';
export { paintAnimations } from './slide-animations/paint-animations';
export type { AnimationCategory } from './slide-animations/part-01';
/** Split into declaration parts under ./slide-animations/ so no single file is a god-file. */
export { ANIMATION_CATALOGUE, ANIMATION_SOUNDS } from './slide-animations/part-01';
export { patchAnimation } from './slide-animations/patch-animation';
export { removeAllAnimations } from './slide-animations/remove-all-animations';
export { removeAnimation } from './slide-animations/remove-animation';
export { reorderAnimation } from './slide-animations/reorder-animation';
export { shapePlayback } from './slide-animations/shape-playback';
export { validateTrigger } from './slide-animations/validate-trigger';
export { withAnimations } from './slide-animations/with-animations';
