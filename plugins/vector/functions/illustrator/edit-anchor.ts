import { announce } from './announce';
import type { Subpath } from './model';

/** Keyboard-only path editing: nudge/set one anchor or handle. */
export function editAnchor(
  subpaths: Subpath[],
  subpathIndex: number,
  anchorIndex: number,
  edit:
    | { kind: 'nudge'; dx: number; dy: number; handle?: 'in' | 'out' }
    | { kind: 'set'; x: number; y: number; handle?: 'in' | 'out' },
): { subpaths: Subpath[]; announcement: string } | null {
  const subpath = subpaths[subpathIndex];
  const anchor = subpath?.anchors[anchorIndex];
  if (!subpath || !anchor) return null;
  const total = subpaths.reduce((sum, s) => sum + s.anchors.length, 0);
  const position =
    subpaths.slice(0, subpathIndex).reduce((sum, s) => sum + s.anchors.length, 0) + anchorIndex + 1;
  const target =
    edit.handle === 'in'
      ? (anchor.inHandle ?? anchor.point)
      : edit.handle === 'out'
        ? (anchor.outHandle ?? anchor.point)
        : anchor.point;
  const next =
    edit.kind === 'nudge'
      ? { x: target.x + edit.dx, y: target.y + edit.dy }
      : { x: edit.x, y: edit.y };
  const moved = { ...anchor };
  if (edit.handle === 'in') moved.inHandle = next;
  else if (edit.handle === 'out') moved.outHandle = next;
  else {
    const dx = next.x - anchor.point.x;
    const dy = next.y - anchor.point.y;
    moved.point = next;
    if (anchor.inHandle) moved.inHandle = { x: anchor.inHandle.x + dx, y: anchor.inHandle.y + dy };
    if (anchor.outHandle)
      moved.outHandle = { x: anchor.outHandle.x + dx, y: anchor.outHandle.y + dy };
  }
  const nextSubpaths = subpaths.map((s, i) =>
    i === subpathIndex
      ? { ...s, anchors: s.anchors.map((a, j) => (j === anchorIndex ? moved : a)) }
      : s,
  );
  return {
    subpaths: nextSubpaths,
    announcement: announce({ type: 'anchor', position, total, x: moved.point.x, y: moved.point.y }),
  };
}
