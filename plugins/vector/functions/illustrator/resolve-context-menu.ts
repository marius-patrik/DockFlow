import {
  CONTEXT_MENU_CATALOGUE,
  type ContextMenuCommand,
  type ContextMenuConfig,
  type ContextMenuContext,
  type ContextMenuItem,
  type ContextMenuTarget,
  type ResolvedContextMenu,
} from './context-menu';

function disabledReason(command: ContextMenuCommand, context: ContextMenuContext): string | null {
  for (const req of command.requires ?? []) {
    if (req === 'selection' && context.selectionCount < 1) return 'needs-selection';
    if (req === 'multi' && context.selectionCount < 2) return 'needs-multiple-selected';
    if (req === 'clipboard' && !context.hasClipboard) return 'clipboard-empty';
    if (req === 'unlocked' && context.locked) return 'target-locked';
  }
  return null;
}

/**
 * Resolve the menu for a target: catalogue filtered by target, user
 * hide/order/separator config applied, separators between groups,
 * leading/trailing/double separators collapsed.
 */
export function resolveContextMenu(
  target: ContextMenuTarget,
  context: ContextMenuContext,
  config: ContextMenuConfig = {},
): ResolvedContextMenu {
  const available = CONTEXT_MENU_CATALOGUE.filter((c) => c.targets.includes(target));
  const byId = new Map(available.map((c) => [c.id, c]));
  const unknown = new Set<string>();
  const known = (ids: string[] | undefined): string[] => {
    const out: string[] = [];
    for (const id of ids ?? []) {
      if (!byId.has(id)) unknown.add(id);
      else if (!out.includes(id)) out.push(id);
    }
    return out;
  };
  const hidden = new Set(known(config.hidden));
  const order = known(config.order).filter((id) => !hidden.has(id));
  const separatorsAfter = new Set(known(config.separatorsAfter));

  const ordered = [
    ...order.map((id) => byId.get(id) as ContextMenuCommand),
    ...available.filter((c) => !hidden.has(c.id) && !order.includes(c.id)),
  ];

  const items: ContextMenuItem[] = [];
  let lastGroup: string | null = null;
  for (const command of ordered) {
    if (lastGroup !== null && command.group !== lastGroup) {
      items.push({ kind: 'separator', id: `sep-before-${command.id}` });
    }
    const reason = disabledReason(command, context);
    items.push({
      kind: 'command',
      id: command.id,
      label: command.label,
      shortcut: command.shortcut ?? null,
      enabled: reason === null,
      disabledReason: reason,
    });
    if (separatorsAfter.has(command.id)) {
      items.push({ kind: 'separator', id: `sep-after-${command.id}` });
    }
    lastGroup = command.group;
  }
  const collapsed = items.filter((item, i) => {
    if (item.kind !== 'separator') return true;
    if (i === 0 || i === items.length - 1) return false;
    return items[i - 1]?.kind !== 'separator';
  });
  return { target, items: collapsed, unknownConfigIds: [...unknown].sort() };
}
