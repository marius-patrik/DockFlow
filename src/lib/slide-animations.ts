/** Animations engine (slice 17, §7): full entrance/emphasis/exit/
 * motion-path catalogue, multiple effects per object, click-group
 * sequencing, Animation Pane model, playback CSS plan, painter and
 * copy ops, motion-path geometry. Pure and junk-tolerant. */

export type {
  AnimationCategory,
  AnimationEffectInfo,
  AnimationPaneRow,
  AnimationTier,
} from './slide-animations/part-01';
/** Split into declaration parts under ./slide-animations/ so no single file is a god-file. */
export {
  ANIMATION_CATALOGUE,
  ANIMATION_SOUNDS,
  addAnimation,
  animationEffectInfo,
  animationPane,
  animationsCatalogue,
  animationTags,
  animationTimingSummary,
  animationUnits,
  changeAnimation,
  clickStepCount,
  copyAnimationsToSlide,
  effectiveAnimations,
  isClosedPathKind,
  newAnimationEntry,
  normalizeAnimationEntry,
  paintAnimations,
  patchAnimation,
  removeAllAnimations,
  removeAnimation,
  reorderAnimation,
  shapeDisplayName,
  validateTrigger,
  withAnimations,
} from './slide-animations/part-01';
export type { PathEditOp, ShapePlayback } from './slide-animations/part-02';
export {
  animationSummary,
  defaultPathPoints,
  editMotionPath,
  motionPathLengthIn,
  motionPathSvg,
  pathPointsOf,
  shapePlayback,
} from './slide-animations/part-02';
