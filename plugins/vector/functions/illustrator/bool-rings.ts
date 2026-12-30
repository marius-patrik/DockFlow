import { fromClipperPaths } from './from-clipper-paths';
import type { BoolOp, ClipperLike, Ring } from './pathfinder';
import { sanitizeRings } from './sanitize-rings';
import { toClipperPaths } from './to-clipper-paths';

export function boolRings(c: ClipperLike, op: BoolOp, subjectIn: Ring[], clipIn: Ring[]): Ring[] {
  const subject = sanitizeRings(subjectIn);
  const clip = sanitizeRings(clipIn);
  if (subject.length === 0) return op === 'union' || op === 'xor' ? clip : [];
  if (clip.length === 0) return op === 'intersect' ? [] : subject;
  const fn = { union: c.UnionD, intersect: c.IntersectD, difference: c.DifferenceD, xor: c.XorD }[
    op
  ];
  return fromClipperPaths(
    fn.call(c, toClipperPaths(c, subject), toClipperPaths(c, clip), c.FillRule.NonZero, 3) as never,
  );
}
