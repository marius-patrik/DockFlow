/** Animations engine (slice 17, §7): full entrance/emphasis/exit/
 * motion-path catalogue, multiple effects per object, click-group
 * sequencing, Animation Pane model, playback CSS plan, painter and
 * copy ops, motion-path geometry. Pure and junk-tolerant. */

/** Split into declaration parts under ./slide-animations/ so no single file is a god-file. */
export {
  ANIMATION_CATALOGUE,
  ANIMATION_SOUNDS,
  animationEffectInfo,
  animationsCatalogue,
  newAnimationEntry,
  normalizeAnimationEntry,
  effectiveAnimations,
  withAnimations,
  addAnimation,
  changeAnimation,
  patchAnimation,
  removeAnimation,
  removeAllAnimations,
  reorderAnimation,
  paintAnimations,
  copyAnimationsToSlide,
  shapeDisplayName,
  animationPane,
  clickStepCount,
  animationTags,
  animationUnits,
  validateTrigger,
  animationTimingSummary,
  isClosedPathKind,
} from './slide-animations/part-01';
export type {
  AnimationCategory,
  AnimationTier,
  AnimationEffectInfo,
  AnimationPaneRow,
} from './slide-animations/part-01';
export {
  defaultPathPoints,
  pathPointsOf,
  motionPathSvg,
  motionPathLengthIn,
  editMotionPath,
  shapePlayback,
  animationSummary,
} from './slide-animations/part-02';
export type { PathEditOp, ShapePlayback } from './slide-animations/part-02';
