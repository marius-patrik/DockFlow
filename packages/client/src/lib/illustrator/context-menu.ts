/**
 * Target-aware context menus (parity §23, PLAN 74): one catalogue of
 * commands per right-click target (object/group/layer/artboard/canvas/
 * text/placed image/guide), enabled state derived from context with a
 * named disabled reason, and user configuration (hide/reorder/extra
 * separators) resolved fail-closed — unknown config ids are reported,
 * never silently dropped. Pure, shared client/server; menu rendering
 * remains.
 */

export type ContextMenuTarget =
  'object' | 'group' | 'layer' | 'artboard' | 'canvas' | 'text' | 'placed-image' | 'guide';

export interface ContextMenuContext {
  selectionCount: number;
  locked?: boolean | undefined;
  hidden?: boolean | undefined;
  hasClipboard?: boolean | undefined;
}

type Requirement = 'selection' | 'multi' | 'clipboard' | 'unlocked';

export interface ContextMenuCommand {
  id: string;
  label: string;
  shortcut?: string | undefined;
  targets: ContextMenuTarget[];
  group: string;
  requires?: Requirement[] | undefined;
}

const cmd = (
  id: string,
  label: string,
  group: string,
  targets: ContextMenuTarget[],
  extra: Partial<ContextMenuCommand> = {},
): ContextMenuCommand => ({ id, label, group, targets, ...extra });

const ARTWORK: ContextMenuTarget[] = ['object', 'group', 'text', 'placed-image'];

export const CONTEXT_MENU_CATALOGUE: ContextMenuCommand[] = [
  cmd('cut', 'Cut', 'edit', ARTWORK, { shortcut: 'Ctrl+X', requires: ['selection', 'unlocked'] }),
  cmd('copy', 'Copy', 'edit', ARTWORK, { shortcut: 'Ctrl+C', requires: ['selection'] }),
  cmd('paste', 'Paste', 'edit', [...ARTWORK, 'canvas', 'layer', 'artboard'], {
    shortcut: 'Ctrl+V',
    requires: ['clipboard'],
  }),
  cmd('paste-in-place', 'Paste in Place', 'edit', ['canvas', 'artboard'], {
    shortcut: 'Ctrl+Shift+V',
    requires: ['clipboard'],
  }),
  cmd('duplicate', 'Duplicate', 'edit', ARTWORK, { requires: ['selection', 'unlocked'] }),
  cmd('delete', 'Delete', 'edit', [...ARTWORK, 'layer', 'artboard', 'guide'], {
    requires: ['unlocked'],
  }),
  cmd('transform-again', 'Transform Again', 'transform', ARTWORK, {
    shortcut: 'Ctrl+D',
    requires: ['selection', 'unlocked'],
  }),
  cmd('transform-each', 'Transform Each…', 'transform', ARTWORK, {
    requires: ['selection', 'unlocked'],
  }),
  cmd('group', 'Group', 'arrange', ['object', 'text', 'placed-image'], {
    shortcut: 'Ctrl+G',
    requires: ['multi', 'unlocked'],
  }),
  cmd('ungroup', 'Ungroup', 'arrange', ['group'], {
    shortcut: 'Ctrl+Shift+G',
    requires: ['unlocked'],
  }),
  cmd('isolate', 'Isolate Selected Group', 'arrange', ['group', 'layer']),
  cmd('bring-to-front', 'Bring to Front', 'arrange', ARTWORK, {
    shortcut: 'Ctrl+Shift+]',
    requires: ['selection', 'unlocked'],
  }),
  cmd('send-to-back', 'Send to Back', 'arrange', ARTWORK, {
    shortcut: 'Ctrl+Shift+[',
    requires: ['selection', 'unlocked'],
  }),
  cmd('make-clipping-mask', 'Make Clipping Mask', 'arrange', ['object', 'group', 'placed-image'], {
    shortcut: 'Ctrl+7',
    requires: ['multi', 'unlocked'],
  }),
  cmd('lock', 'Lock', 'state', [...ARTWORK, 'layer', 'guide']),
  cmd('hide', 'Hide', 'state', [...ARTWORK, 'layer'], { shortcut: 'Ctrl+3' }),
  cmd('outline-stroke', 'Outline Stroke', 'object', ['object', 'group'], {
    requires: ['selection', 'unlocked'],
  }),
  cmd('expand-appearance', 'Expand Appearance', 'object', ARTWORK, {
    requires: ['selection', 'unlocked'],
  }),
  cmd('create-outlines', 'Create Outlines', 'text', ['text'], {
    shortcut: 'Ctrl+Shift+O',
    requires: ['selection', 'unlocked'],
  }),
  cmd('find-replace', 'Find and Replace…', 'text', ['text']),
  cmd('check-spelling', 'Check Spelling…', 'text', ['text']),
  cmd('relink', 'Relink…', 'placed', ['placed-image']),
  cmd('embed-image', 'Embed Image', 'placed', ['placed-image'], { requires: ['unlocked'] }),
  cmd('edit-original', 'Edit Original', 'placed', ['placed-image']),
  cmd('new-layer', 'New Layer', 'layer', ['layer', 'canvas']),
  cmd('duplicate-layer', 'Duplicate Layer', 'layer', ['layer']),
  cmd('layer-options', 'Layer Options…', 'layer', ['layer']),
  cmd('collect-in-new-layer', 'Collect in New Layer', 'layer', ['layer', 'object', 'group'], {
    requires: ['selection'],
  }),
  cmd('duplicate-artboard', 'Duplicate Artboard', 'artboard', ['artboard']),
  cmd('artboard-options', 'Artboard Options…', 'artboard', ['artboard']),
  cmd('rearrange-artboards', 'Rearrange All Artboards…', 'artboard', ['artboard', 'canvas']),
  cmd('fit-artboard-to-artwork', 'Fit to Artwork Bounds', 'artboard', ['artboard'], {
    requires: ['unlocked'],
  }),
  cmd('select-all', 'Select All', 'canvas', ['canvas'], { shortcut: 'Ctrl+A' }),
  cmd('deselect', 'Deselect', 'canvas', ['canvas'], {
    shortcut: 'Ctrl+Shift+A',
    requires: ['selection'],
  }),
  cmd('show-all', 'Show All', 'canvas', ['canvas'], { shortcut: 'Ctrl+Alt+3' }),
  cmd('unlock-all', 'Unlock All', 'canvas', ['canvas'], { shortcut: 'Ctrl+Alt+2' }),
  cmd('lock-guides', 'Lock Guides', 'guide', ['guide', 'canvas'], { shortcut: 'Ctrl+Alt+;' }),
  cmd('clear-guides', 'Clear Guides', 'guide', ['guide', 'canvas']),
  cmd('release-guides', 'Release Guides', 'guide', ['guide'], { requires: ['unlocked'] }),
  cmd('make-guides', 'Make Guides', 'guide', ['object', 'group'], {
    shortcut: 'Ctrl+5',
    requires: ['selection', 'unlocked'],
  }),
];

export interface ContextMenuConfig {
  /** Command ids the user hid. */
  hidden?: string[] | undefined;
  /** Preferred order; listed commands come first in this order. */
  order?: string[] | undefined;
  /** Command ids after which an extra separator is inserted. */
  separatorsAfter?: string[] | undefined;
}

export type ContextMenuItem =
  | {
      kind: 'command';
      id: string;
      label: string;
      shortcut: string | null;
      enabled: boolean;
      disabledReason: string | null;
    }
  | { kind: 'separator'; id: string };

export interface ResolvedContextMenu {
  target: ContextMenuTarget;
  items: ContextMenuItem[];
  /** Config ids that name no command for this target; reported, not dropped. */
  unknownConfigIds: string[];
}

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

/** Named config issues for a target; empty array means valid. */
export function validateContextMenuConfig(
  target: ContextMenuTarget,
  config: ContextMenuConfig,
): string[] {
  const issues: string[] = [];
  const available = new Set(
    CONTEXT_MENU_CATALOGUE.filter((c) => c.targets.includes(target)).map((c) => c.id),
  );
  const check = (field: string, ids: string[] | undefined) => {
    const seen = new Set<string>();
    for (const id of ids ?? []) {
      if (!available.has(id)) issues.push(`unknown-id:${field}:${id}`);
      if (seen.has(id)) issues.push(`duplicate-id:${field}:${id}`);
      seen.add(id);
    }
  };
  check('hidden', config.hidden);
  check('order', config.order);
  check('separatorsAfter', config.separatorsAfter);
  for (const id of new Set(config.order ?? [])) {
    if ((config.hidden ?? []).includes(id)) issues.push(`hidden-and-ordered:${id}`);
  }
  return issues;
}
