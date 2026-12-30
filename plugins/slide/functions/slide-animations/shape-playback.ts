import type { Slide, SlideShape } from '../slide-model';
import { animationEffectInfo } from './animation-effect-info';
import { animationPane } from './animation-pane';
import { keyframesFor } from './keyframes-for';
import { motionPathSvg } from './motion-path-svg';
import type { ShapePlayback } from './part-02';

/** Playback state of one shape at a present click step. Step 0 =
 * before first click; group g effects run when step reaches g. */
export function shapePlayback(
  slide: Slide,
  shape: SlideShape,
  step: number,
  scalePxPerIn = 96,
): ShapePlayback {
  const rows = animationPane(slide).filter((r) => r.shapeId === shape.id);
  let visible = true;
  let dimmed = false;
  let animation: string | undefined;
  let keyframes = '';
  let offsetPath: string | undefined;
  for (const row of rows) {
    const { entry } = row;
    const group = row.clickGroup;
    const started = group >= 0 && step >= group;
    const running = group >= 0 && step === group;
    if (entry.category === 'entrance' && group > 0 && !started) visible = false;
    if (entry.category === 'exit' && started) visible = false;
    if (started && entry.afterEffect === 'dim') dimmed = true;
    if (started && entry.afterEffect === 'hide-after' && !running) visible = false;
    if (running || (group === 0 && step === 0)) {
      const info = animationEffectInfo(entry.category, entry.effect);
      const name = `slide-anim-${entry.id.replace(/[^a-zA-Z0-9-]/g, '')}`;
      if (entry.category === 'path') {
        offsetPath = `path("${motionPathSvg(entry, scalePxPerIn)}")`;
        keyframes += `@keyframes ${name}{from{offset-distance:0%}to{offset-distance:100%}}`;
      } else {
        const frames = keyframesFor(info?.motion ?? 'fade', entry.direction);
        const exit = entry.category === 'exit';
        const from = exit ? frames.to : frames.from;
        const to = exit ? frames.from : frames.to;
        keyframes += `@keyframes ${name}{from{${from}}${frames.mid ? `60%{${frames.mid}}` : ''}to{${to}}}`;
      }
      const iterations =
        entry.repeatCount === -1 || entry.repeatCount === -2
          ? 'infinite'
          : entry.repeatCount > 0
            ? String(entry.repeatCount + 1)
            : '1';
      const easing = entry.bounceEnd
        ? 'cubic-bezier(0.34,1.8,0.64,1)'
        : entry.smoothStartPct > 0 && entry.smoothEndPct > 0
          ? 'ease-in-out'
          : entry.smoothStartPct > 0
            ? 'ease-in'
            : 'ease-out';
      animation = `${name} ${entry.durationMs}ms ${easing} ${entry.delayMs}ms ${iterations} ${entry.autoReverse ? 'alternate' : 'normal'} both`;
    }
  }
  return {
    visible,
    dimmed,
    ...(animation ? { animation } : {}),
    keyframes,
    ...(offsetPath ? { offsetPath } : {}),
  };
}
