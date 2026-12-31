import type { Pt } from './cam-surface-model';

/** Chain contour segments into polylines by endpoint proximity. */
export function chainSegments(segments: Array<[Pt, Pt]>, tolerance: number): Pt[][] {
  const remaining = [...segments];
  const chains: Pt[][] = [];
  while (remaining.length > 0) {
    const first = remaining.pop()!;
    const chain: Pt[] = [first[0], first[1]];
    let grew = true;
    while (grew && remaining.length > 0) {
      grew = false;
      const tail = chain[chain.length - 1]!;
      const head = chain[0]!;
      for (let i = 0; i < remaining.length; i++) {
        const [a, b] = remaining[i]!;
        if (Math.hypot(a[0] - tail[0], a[1] - tail[1]) <= tolerance) {
          chain.push(b);
        } else if (Math.hypot(b[0] - tail[0], b[1] - tail[1]) <= tolerance) {
          chain.push(a);
        } else if (Math.hypot(b[0] - head[0], b[1] - head[1]) <= tolerance) {
          chain.unshift(a);
        } else if (Math.hypot(a[0] - head[0], a[1] - head[1]) <= tolerance) {
          chain.unshift(b);
        } else continue;
        remaining.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (chain.length > 1) chains.push(chain);
  }
  return chains;
}
