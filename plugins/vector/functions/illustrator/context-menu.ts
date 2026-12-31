const cmd = (
  id: string,
  label: string,
  group: string,
  targets: ContextMenuTarget[],
  extra: Partial<ContextMenuCommand> = {},
): ContextMenuCommand => ({ id, label, group, targets, ...extra });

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
