import type { Slide } from '../slide-model';
import { animationEffectInfo } from './animation-effect-info';
import { effectiveAnimations } from './effective-animations';
import type { AnimationPaneRow } from './part-01';
import { shapeDisplayName } from './shape-display-name';

/** Pane rows in playback order: slide shape order, then list order,
 * click groups numbered from on-click entries. */
export function animationPane(slide: Slide): AnimationPaneRow[] {
  const rows: AnimationPaneRow[] = [];
  let group = 0;
  for (const shape of slide.shapes) {
    for (const entry of effectiveAnimations(shape)) {
      if (entry.start === 'on-click' && entry.triggerKind === 'none') group += 1;
      rows.push({
        shapeId: shape.id,
        shapeName: shapeDisplayName(shape),
        entry,
        label: animationEffectInfo(entry.category, entry.effect)?.label ?? entry.effect,
        clickGroup: entry.triggerKind === 'none' ? group : -1,
      });
    }
  }
  return rows;
}
