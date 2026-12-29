import type { ToolbarAction } from '@/lib/toolbar';

/**
 * Drop panel context contributions that duplicate a target action.
 * A panel registers generic actions (e.g. `files.new-file` "New
 * file…") while the clicked target registers its own scoped version
 * (`file.new-file` "New file"); showing both scatters the same verb
 * across the menu. Duplicates match on the label with trailing
 * ellipsis/punctuation removed, so a same-suffix action for a
 * different object (labelled differently) is kept. Non-duplicates
 * keep their order and stay reachable.
 */
export function dedupeContributionActions(
  contributions: ToolbarAction[],
  targetActions: ToolbarAction[],
): ToolbarAction[] {
  const label = (value: string) => value.replace(/[.…\s]+$/u, '').toLowerCase();
  const targetLabels = new Set(targetActions.map((action) => label(action.label)));
  return contributions.filter((action) => !targetLabels.has(label(action.label)));
}
