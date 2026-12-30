import type { Slide } from '../slide-model';
import { animationPane } from './animation-pane';

/** Numbered tags: shapeId -> click numbers shown on the object. */
export function animationTags(slide: Slide): Record<string, number[]> {
  const tags: Record<string, number[]> = {};
  for (const row of animationPane(slide)) {
    if (row.clickGroup <= 0) continue;
    const list = tags[row.shapeId] ?? [];
    if (!list.includes(row.clickGroup)) list.push(row.clickGroup);
    tags[row.shapeId] = list;
  }
  return tags;
}
