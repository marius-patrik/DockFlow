/**
 * The inverse of an applied settings patch (UX §12 undo): every key
 * the patch touched returns to its previous value, including keys
 * the patch introduced (restored to `undefined`, dropped on
 * persist). Keys the patch never touched stay untouched, so undoing
 * a profile switch or context-menu edit cannot clobber unrelated
 * changes made since.
 */
export function restorePatch(
  previous: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const restore: Record<string, unknown> = {};
  for (const key of Object.keys(patch)) restore[key] = previous[key];
  return restore;
}
