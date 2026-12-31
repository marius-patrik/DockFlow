import { refKey } from './direct-selection-ref-key';
import type { AnchorRef } from './selection';

/** Shift-click anchor toggling: add missing refs, remove present ones. */
export function toggleAnchorRefs(current: AnchorRef[], refs: AnchorRef[]): AnchorRef[] {
  const present = new Set(current.map(refKey));
  const toggled = new Set(refs.map(refKey));
  const kept = current.filter((ref) => !toggled.has(refKey(ref)));
  const added = refs.filter(
    (ref, i) => !present.has(refKey(ref)) && refs.findIndex((r) => refKey(r) === refKey(ref)) === i,
  );
  return [...kept, ...added];
}
