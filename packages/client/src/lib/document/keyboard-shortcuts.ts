import { omitUndefined } from '../omit-undefined';
import {
  DOCUMENT_SHORTCUTS as CATALOGUE_SHORTCUTS,
  type DocumentShortcut as CatalogueShortcut,
  SHORTCUT_CATEGORIES,
  type ShortcutCategory,
  type ShortcutPlatform,
} from './keyboard-shortcut-catalogue';

export { SHORTCUT_CATEGORIES, type ShortcutCategory, type ShortcutPlatform };

/** Catalogue entry plus display fields for the assignment API. */
export interface DocumentShortcut extends CatalogueShortcut {
  /** English label. */
  label: string;
  /** Registry command id (same as `id`). */
  command: string;
  /** Context-scoped bindings may reuse keys outside their context. */
  context?: string;
}

export const DOCUMENT_SHORTCUTS: DocumentShortcut[] = CATALOGUE_SHORTCUTS.map((entry) =>
  omitUndefined({
    ...entry,
    label: entry.labels.en,
    command: entry.id,
    context:
      entry.category === 'tables' ? 'table' : entry.category === 'outline' ? 'outline' : undefined,
  }),
);

export const DISPLAY_MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift'] as const;

export const MODIFIER_ALIASES: Record<string, string> = {
  ctrl: 'Ctrl',
  control: 'Ctrl',
  cmd: 'Ctrl',
  command: 'Ctrl',
  meta: 'Ctrl',
  mod: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  opt: 'Alt',
  shift: 'Shift',
};

export interface ShortcutKeyEvent {
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  code?: string;
  key?: string;
}

export const CODE_KEYS: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  Equal: '=',
  Minus: '-',
  BracketLeft: '[',
  BracketRight: ']',
  Period: '>',
  Comma: '<',
};

/** template → shortcutId → binding, or null when removed. */
export type ShortcutAssignments = Record<string, Record<string, string | null>>;

export interface ResolvedShortcut extends DocumentShortcut {
  /** Effective binding, or null when the user removed it. */
  effectiveBinding: string | null;
  customized: boolean;
}

export interface ShortcutConflict {
  binding: string;
  shortcutIds: string[];
}

export const BY_ID = new Map(DOCUMENT_SHORTCUTS.map((shortcut) => [shortcut.id, shortcut]));

export const MODIFIER_ORDER = ['mod', 'alt', 'shift'] as const;

export const KEY_ALIASES: Record<string, string> = {
  ctrl: 'mod',
  control: 'mod',
  cmd: 'mod',
  command: 'mod',
  meta: 'mod',
  option: 'alt',
  esc: 'escape',
  return: 'enter',
  spacebar: 'space',
  ' ': 'space',
  del: 'delete',
  ins: 'insert',
  pgup: 'pageup',
  pgdn: 'pagedown',
  left: 'arrowleft',
  right: 'arrowright',
  up: 'arrowup',
  down: 'arrowdown',
  plus: '=',
};

export type ShortcutOverrides = Record<string, string>;

/**
 * Bindings Word shares by context: Alt+Shift+Up/Down moves a table row
 * inside a table and a paragraph in outline context. Both commands
 * keep the binding; dispatch picks by context, conflicts ignore it.
 */
export const CONTEXT_SHARED_BINDINGS = new Set(['alt+shift+arrowup', 'alt+shift+arrowdown']);

export interface ShortcutBindingConflict {
  binding: string;
  commandIds: string[];
}

// ---- Per-template layer -------------------------------------------------
export const SHORTCUT_TEMPLATES_KEY = 'dockflow-document-shortcut-templates';

export const DEFAULT_TEMPLATE = 'Normal';

export interface ShortcutTemplateStore {
  active: string;
  templates: Record<string, ShortcutOverrides>;
}

// ---- Labels / printing ----------------------------------------------------
export const KEY_LABELS: Record<string, string> = {
  enter: 'Enter',
  escape: 'Esc',
  space: 'Space',
  tab: 'Tab',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
  delete: 'Delete',
  backspace: 'Backspace',
  insert: 'Insert',
};

/** Hanging indent: first-line indent toggles to -1.27cm (0.5"). */
export const HANGING_INDENT_CM = -1.27;
