import type { CommentPin } from './accessibility';

export function commentPinList(
  pins: CommentPin[],
): (CommentPin & { position: number; total: number })[] {
  return pins.map((pin, i) => ({ ...pin, position: i + 1, total: pins.length }));
}
