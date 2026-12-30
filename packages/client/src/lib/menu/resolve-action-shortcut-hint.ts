import type { ToolbarAction } from '@/lib/toolbar';

/**
 * Keybinding hint for a toolbar/menu action (VS Code parity §16:
 * hints in menus, palette and tooltips). One resolver for every
 * surface, so a hint can never disagree between them:
 *
 * 1. The live binding of the command sharing the action's id wins —
 *    ids shared with shell globals (`file.save`, `edit.undo`, …)
 *    replace the global item by design, and the live label follows
 *    rebinding and platform (a contributor's hardcoded `⌘S` is wrong
 *    on Windows/Linux and stale after a rebind).
 * 2. The contributor's explicit `shortcut` is the fallback for
 *    actions with no bound command (e.g. `file.open` pointing at the
 *    palette binding, or a panel-local key).
 * 3. Neither means no hint renders — never an empty chip.
 */
export function resolveActionShortcutHint(
  action: Pick<ToolbarAction, 'id' | 'shortcut'>,
  bindingLabelFor: (commandId: string) => string,
): string | undefined {
  const live = action.id.trim() ? bindingLabelFor(action.id).trim() : '';
  if (live) return live;
  const explicit = action.shortcut?.trim();
  return explicit ? explicit : undefined;
}
