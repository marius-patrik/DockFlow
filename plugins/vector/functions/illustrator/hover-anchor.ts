import { directHitTest } from './direct-hit-test';
import type { Vec, VectorDocument } from './model';
import type { AnchorRef } from './selection';

/**
 * Anchor under the pointer for the highlight-on-mouse-over preference;
 * null when the preference is off or nothing is within tolerance.
 */
export function hoverAnchor(doc: VectorDocument, point: Vec, tolerance: number): AnchorRef | null {
  if (!doc.viewPrefs.highlightAnchorsOnHover) return null;
  const hit = directHitTest(doc, point, tolerance);
  return hit?.kind === 'anchor' ? hit.ref : null;
}
