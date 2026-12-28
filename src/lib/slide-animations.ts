/** Animations engine (slice 17, §7): full entrance/emphasis/exit/
 * motion-path catalogue, multiple effects per object, click-group
 * sequencing, Animation Pane model, playback CSS plan, painter and
 * copy ops, motion-path geometry. Pure and junk-tolerant. */

export type { AnimationCategory } from './slide-animations/part-01';
/** Split into declaration parts under ./slide-animations/ so no single file is a god-file. */
export {
  ANIMATION_CATALOGUE,
  ANIMATION_SOUNDS,
  addAnimation,
  animationPane,
  animationsCatalogue,
  animationTags,
  animationTimingSummary,
  animationUnits,
  changeAnimation,
  clickStepCount,
  copyAnimationsToSlide,
  effectiveAnimations,
  newAnimationEntry,
  normalizeAnimationEntry,
  paintAnimations,
  patchAnimation,
  removeAllAnimations,
  removeAnimation,
  reorderAnimation,
  validateTrigger,
  withAnimations,
} from './slide-animations/part-01';

export {
  animationSummary,
  editMotionPath,
  motionPathLengthIn,
  motionPathSvg,
  shapePlayback,
} from './slide-animations/part-02';
