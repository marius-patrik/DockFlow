import type { Subpath } from './model';

/** Reverse path direction (handles swap sides). */
export function reverseSubpaths(subpaths: Subpath[]): Subpath[] {
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: [...sp.anchors].reverse().map((a) => ({
      ...a,
      inHandle: a.outHandle,
      outHandle: a.inHandle,
    })),
  }));
}
