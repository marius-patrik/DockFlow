import { COACH_MARKS, type CoachMark } from './coach-mark-registry';

/**
 * The next mark to show: first unseen whose anchor is available
 * (centred marks are always available). Unavailable marks stay
 * unseen so they can appear if the element returns to the layout.
 */
export function nextCoachMark(
  seen: string[],
  availableElementIds: ReadonlySet<string>,
  options: { suppressed?: boolean } = {},
): CoachMark | null {
  // First-run/setup surface owns the screen: the tour waits unseen
  // instead of overlaying the setup checklist.
  if (options.suppressed) return null;
  const seenSet = new Set(seen);
  for (const mark of COACH_MARKS) {
    if (seenSet.has(mark.id)) continue;
    if (mark.anchorElementId !== null && !availableElementIds.has(mark.anchorElementId)) {
      continue;
    }
    return mark;
  }
  return null;
}
