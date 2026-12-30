import { fmt } from './fmt';
import type { Subpath } from './model-types';

export function subpathToPathData(sp: Subpath): string {
  const n = sp.anchors.length;
  if (n === 0) return '';
  const firstAnchor = sp.anchors[0];
  if (!firstAnchor) return '';
  let d = `M ${fmt(firstAnchor.point)}`;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    if (a.outHandle || b.inHandle) {
      d += ` C ${fmt(a.outHandle ?? a.point)} ${fmt(b.inHandle ?? b.point)} ${fmt(b.point)}`;
    } else {
      d += ` L ${fmt(b.point)}`;
    }
  }
  return sp.closed ? `${d} Z` : d;
}
