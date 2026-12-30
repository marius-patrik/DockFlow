import type { SlideAnimationEntry } from '../slide-model';
import { normalizeAnimationEntry } from './normalize-animation-entry';
import type { PathEditOp } from './part-02';
import { pathPointsOf } from './path-points-of';

export function editMotionPath(entry: SlideAnimationEntry, edit: PathEditOp): SlideAnimationEntry {
  const points = [...pathPointsOf(entry)];
  if (edit.op === 'reverse') return { ...entry, pathReversed: !entry.pathReversed };
  if (edit.op === 'toggleClosed') return { ...entry, pathClosed: !entry.pathClosed };
  if (edit.op === 'toggleOriginLocked')
    return { ...entry, pathOriginLocked: !entry.pathOriginLocked };
  if (edit.op === 'move' && points[edit.index]) points[edit.index] = { x: edit.x, y: edit.y };
  if (edit.op === 'add')
    points.splice(Math.min(edit.afterIndex + 1, points.length), 0, { x: edit.x, y: edit.y });
  if (edit.op === 'remove' && points.length > 2) points.splice(edit.index, 1);
  return normalizeAnimationEntry({ ...entry, pathPoints: points, pathReversed: false });
}
