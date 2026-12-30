import type { Slide, SlideAnimationEntry, SlideShape } from '../slide-model';
import { shapeDisplayName } from './shape-display-name';

export function validateTrigger(slide: Slide, entry: SlideAnimationEntry): string {
  if (entry.triggerKind === 'click-shape') {
    if (!entry.triggerShapeId) return 'Trigger needs a target object';
    if (!slide.shapes.some((s) => s.id === entry.triggerShapeId))
      return 'Trigger object no longer exists';
    return `Starts on click of ${shapeDisplayName(slide.shapes.find((s) => s.id === entry.triggerShapeId) as SlideShape)}`;
  }
  if (entry.triggerKind === 'bookmark')
    return entry.triggerBookmark
      ? `Starts at bookmark "${entry.triggerBookmark}"`
      : 'Bookmark trigger needs a bookmark name';
  return '';
}
