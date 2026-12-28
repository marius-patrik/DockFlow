/**
 * Document keyboard shortcuts (Word parity §19): one canonical catalogue
 * (keyboard-shortcut-catalogue.ts, registry-format bindings) with two
 * API surfaces over it — the registry-format overrides/dispatch API and
 * the display-format (Ctrl+Shift+W) per-template assignment API the
 * customize bar uses. Contract: docs/plans/document-keyboard-shortcuts.md.
 * Form follows function.
 */
import {
  DOCUMENT_SHORTCUTS as CATALOGUE_SHORTCUTS,
  type DocumentShortcut as CatalogueShortcut,
 * Document keyboard shortcuts (Word parity §19).
 *
 * One canonical catalogue of every Word shortcut the Document editor
 * honours, as data: command id, category, default binding (shell
 * registry format, `mod` = Ctrl on Windows/Linux, Cmd on macOS) and
 * EN/CS/SK labels. The editor registers these in the shell keybinding
 * registry (Settings → Keybindings rebinds them through
 * `keybindings.overrides`) and dispatches them itself from a
 * capture-phase listener, merging settings overrides with the active
 * per-template layer. Contract: docs/plans/document-keyboard-shortcuts.md.

  DOCUMENT_SHORTCUTS,
  type DocumentShortcut,
  SHORTCUT_CATEGORIES,
  type ShortcutCategory,
  type ShortcutLocale,
  type ShortcutPlatform,
} from './keyboard-shortcut-catalogue';

export type { ShortcutCategory, ShortcutLocale, ShortcutPlatform };
export { SHORTCUT_CATEGORIES };

/** Catalogue entry plus display fields for the assignment API. */
export interface DocumentShortcut extends CatalogueShortcut {
  /** English label. */
  label: string;
  /** Registry command id (same as `id`). */
  command: string;
  /** Context-scoped bindings may reuse keys outside their context. */
  context?: string;
}

export const DOCUMENT_SHORTCUTS: DocumentShortcut[] = CATALOGUE_SHORTCUTS.map((entry) => ({
  ...entry,
  label: entry.labels.en,
  command: entry.id,
  context:
    entry.category === 'tables' ? 'table' : entry.category === 'outline' ? 'outline' : undefined,
}));

const DISPLAY_MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift'] as const;
const MODIFIER_ALIASES: Record<string, string> = {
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

/** Canonical binding: modifiers Ctrl, Alt, Shift in order, key last. */
export function normalizeBinding(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parts = raw
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const modifiers = new Set<string>();
  let key: string | null = null;
  for (const part of parts) {
    const modifier = MODIFIER_ALIASES[part.toLowerCase()];
    if (modifier) modifiers.add(modifier);
    else if (key === null) key = part.length === 1 ? part.toUpperCase() : part;
    else return null;
  }
  if (key === null) {
    // Bare Alt is the ribbon-keytips binding; other bare modifiers
    // are not assignable.
    return modifiers.size === 1 && modifiers.has('Alt') ? 'Alt' : null;
  }
  const ordered = DISPLAY_MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier));
  return [...ordered, key].join('+');
}

/** macOS equivalent: Ctrl→Cmd, Alt→Option, F-keys unchanged. */
export function macBinding(binding: string): string {
  const normalized = normalizeBinding(binding);
  if (!normalized) return binding;
  return normalized
    .split('+')
    .map((part) => (part === 'Ctrl' ? 'Cmd' : part === 'Alt' ? 'Option' : part))
    .join('+');
}

export interface ShortcutKeyEvent {
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  code?: string;
  key?: string;
}

const CODE_KEYS: Record<string, string> = {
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

/** DOM keydown shape → canonical binding (layout-independent). */
export function bindingFromKeyboardEvent(event: ShortcutKeyEvent): string | null {
  const code = event.code ?? '';
  let key: string | null = null;
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
  else if (/^F[0-9]{1,2}$/.test(code)) key = code;
  else if (CODE_KEYS[code]) key = CODE_KEYS[code];
  else if (event.key && event.key.length === 1) key = event.key.toUpperCase();
  if (!key) return null;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(key);
  return normalizeBinding(parts.join('+'));
}

/* ---------------- Custom assignments per template ---------------- */

/** template → shortcutId → binding, or null when removed. */
export type ShortcutAssignments = Record<string, Record<string, string | null>>;

export interface ResolvedShortcut extends DocumentShortcut {
  /** Effective binding, or null when the user removed it. */
  effectiveBinding: string | null;
  customized: boolean;
}

export function resolveAssignments(
  assignments: ShortcutAssignments,
  template: string,
): ResolvedShortcut[] {
  const overrides = assignments[template] ?? {};
  return DOCUMENT_SHORTCUTS.map((entry) => {
    const customized = entry.id in overrides;
    return {
      ...entry,
      effectiveBinding: customized
        ? overrides[entry.id]
        : formatShortcutBinding(entry.binding, 'windows'),
      customized,
    };
  });
}

export interface ShortcutConflict {
  binding: string;
  shortcutIds: string[];
}

/** Bindings claimed by more than one command in a template. */
export function shortcutConflicts(
  assignments: ShortcutAssignments,
  template: string,
): ShortcutConflict[] {
  const byBinding = new Map<string, string[]>();
  for (const entry of resolveAssignments(assignments, template)) {
    if (!entry.effectiveBinding) continue;
    const scope = `${entry.context ?? 'global'}:${entry.effectiveBinding}`;
    const ids = byBinding.get(scope) ?? [];
    ids.push(entry.id);
    byBinding.set(scope, ids);
  }
  return [...byBinding.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([scope, shortcutIds]) => ({ binding: scope.split(':').slice(1).join(':'), shortcutIds }))
    .sort((a, b) => a.binding.localeCompare(b.binding));
}

export function assignShortcut(
  assignments: ShortcutAssignments,
  template: string,
  shortcutId: string,
  binding: string,
): { assignments: ShortcutAssignments; conflicts: ShortcutConflict[] } {
  const normalized = normalizeBinding(binding);
  if (!normalized || !DOCUMENT_SHORTCUTS.some((entry) => entry.id === shortcutId)) {
    return { assignments, conflicts: shortcutConflicts(assignments, template) };
  }
  const next: ShortcutAssignments = {
    ...assignments,
    [template]: { ...(assignments[template] ?? {}), [shortcutId]: normalized },
  };
  return { assignments: next, conflicts: shortcutConflicts(next, template) };
}

export function removeShortcut(
  assignments: ShortcutAssignments,
  template: string,
  shortcutId: string,
): ShortcutAssignments {
  if (!DOCUMENT_SHORTCUTS.some((entry) => entry.id === shortcutId)) return assignments;
  return {
    ...assignments,
    [template]: { ...(assignments[template] ?? {}), [shortcutId]: null },
  };
}

export function resetShortcuts(
  assignments: ShortcutAssignments,
  template: string,
): ShortcutAssignments {
  const next = { ...assignments };
  delete next[template];
  return next;
}

export function serializeAssignments(assignments: ShortcutAssignments): string {
  return JSON.stringify(assignments);
}

export function deserializeAssignments(raw: unknown): ShortcutAssignments {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const known = new Set(DOCUMENT_SHORTCUTS.map((entry) => entry.id));
  const result: ShortcutAssignments = {};
  for (const [template, overrides] of Object.entries(parsed as Record<string, unknown>)) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) continue;
    const clean: Record<string, string | null> = {};
    for (const [id, binding] of Object.entries(overrides as Record<string, unknown>)) {
      if (!known.has(id)) continue;
      if (binding === null) clean[id] = null;
      else {
        const normalized = normalizeBinding(binding);
        if (normalized) clean[id] = normalized;
      }
    }
    if (Object.keys(clean).length > 0) result[template] = clean;
  }
  return result;
}

/** Sorted listing for §18 print-what key assignments. */
export function printKeyAssignments(
  assignments: ShortcutAssignments = {},
  template = 'Normal',
): Array<{ keys: string; command: string }> {
  return resolveAssignments(assignments, template)
    .filter((entry) => entry.effectiveBinding)
    .map((entry) => ({
      keys: entry.effectiveBinding as string,
      command: `${entry.category.charAt(0).toUpperCase()}${entry.category.slice(1)}: ${entry.label}`,
    }))
    .sort((a, b) => a.keys.localeCompare(b.keys) || a.command.localeCompare(b.command));
}

/** Unique Alt keytip letter per label, first free letter wins. */
export function ribbonKeytips(labels: string[]): Record<string, string> {
  const used = new Set<string>();
  const tips: Record<string, string> = {};
  for (const label of labels) {
    const letters = label.toUpperCase().replace(/[^A-Z0-9]/g, '');
    let tip = [...letters].find((letter) => !used.has(letter));
    if (!tip) {
      tip = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].find((letter) => !used.has(letter));
    }
    if (tip) {
      used.add(tip);
      tips[label] = tip;
    }
  }
  return tips;
}

export function searchShortcuts(query: string): DocumentShortcut[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...DOCUMENT_SHORTCUTS];
  return DOCUMENT_SHORTCUTS.filter(
    (entry) =>
      entry.label.toLowerCase().includes(needle) ||
      entry.category.toLowerCase().includes(needle) ||
      entry.binding.toLowerCase().includes(needle) ||
      formatShortcutBinding(entry.binding, 'windows').toLowerCase().includes(needle) ||
      formatShortcutBinding(entry.binding, 'macos').toLowerCase().includes(needle) ||
      macBinding(formatShortcutBinding(entry.binding, 'windows')).toLowerCase().includes(needle),
  );
}

/** Command id for a canonical binding under a template, if any. */
export function commandForBinding(
  assignments: ShortcutAssignments,
  template: string,
  binding: string,
): string | null {
  const normalized = normalizeBinding(binding);
  if (!normalized) return null;
  const hit = resolveAssignments(assignments, template).find(
    (entry) => entry.effectiveBinding === normalized,
  );
  return hit?.command ?? null;
}

export {
  DOCUMENT_SHORTCUTS,
  type DocumentShortcut,
  SHORTCUT_CATEGORIES,
  type ShortcutCategory,
  type ShortcutLocale,
  type ShortcutPlatform,
const BY_ID = new Map(DOCUMENT_SHORTCUTS.map((shortcut) => [shortcut.id, shortcut]));

export function shortcutById(id: string): DocumentShortcut | null {
  return BY_ID.get(id) ?? null;
}
export function shortcutLabel(shortcut: DocumentShortcut, locale: string): string {
  return shortcut.labels[locale as ShortcutLocale] ?? shortcut.labels.en;
}

const MODIFIER_ORDER = ['mod', 'alt', 'shift'] as const;
const KEY_ALIASES: Record<string, string> = {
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

/** Canonical binding (`Ctrl+Shift+W` → `mod+shift+w`), or null if invalid. */
export function normalizeShortcutBinding(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  if (raw === 'alt') return 'alt';
  const parts = raw.split('+').map((part) => KEY_ALIASES[part.trim()] ?? part.trim());
  if (parts.some((part) => !part)) return null;
  const modifiers = new Set<string>();
  const keys: string[] = [];
  const modifiers = new Set<string>();
  for (const part of parts) {
    if ((MODIFIER_ORDER as readonly string[]).includes(part)) modifiers.add(part);
    else keys.push(part);
  }
  if (keys.length !== 1) return null;
  const key = keys[0];
  if (
    !/^(f\d{1,2}|[a-z0-9]|arrow(left|right|up|down)|home|end|pageup|pagedown|enter|escape|space|tab|delete|backspace|insert|=|-|>|<|\[|\]|,|\.|\/|'|`|;)$/.test(
      key,
    )
  ) {
    return null;
  }
  return [...MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier)), key].join('+');
}

export type ShortcutOverrides = Record<string, string>;

/** Effective binding: override wins, empty string = removed. */
export function effectiveBinding(shortcut: DocumentShortcut, overrides: ShortcutOverrides): string {
  const override = overrides[shortcut.id];
  if (override === undefined) return shortcut.binding;
  return normalizeShortcutBinding(override) ?? '';
}

export function isShortcutOverridden(
  shortcut: DocumentShortcut,
  overrides: ShortcutOverrides,
): boolean {
  return shortcut.id in overrides && effectiveBinding(shortcut, overrides) !== shortcut.binding;
}

/**
 * Bindings Word shares by context: Alt+Shift+Up/Down moves a table row
 * inside a table and a paragraph in outline context. Both commands
 * keep the binding; dispatch picks by context, conflicts ignore it.
 */
export const CONTEXT_SHARED_BINDINGS = new Set(['alt+shift+arrowup', 'alt+shift+arrowdown']);

/** Command a pressed binding runs under these overrides, if any. */
export function matchShortcut(
  binding: string,
  overrides: ShortcutOverrides,
  context: 'tables' | 'outline' | 'document' = 'document',
): DocumentShortcut | null {
  const normalized = normalizeShortcutBinding(binding);
  if (!normalized) return null;
  const matches = DOCUMENT_SHORTCUTS.filter(
    (shortcut) => effectiveBinding(shortcut, overrides) === normalized,
  );
  if (matches.length <= 1) return matches[0] ?? null;
  return (
    matches.find((shortcut) => shortcut.category === context) ??
    matches.find((shortcut) => shortcut.category !== 'tables') ??
    matches[0]
  );
}
export interface ShortcutBindingConflict {
  binding: string;
  commandIds: string[];
}
/** Bindings claimed by more than one catalogue command. */
export function findShortcutConflicts(overrides: ShortcutOverrides): ShortcutBindingConflict[] {

export interface ShortcutConflict {
export function findShortcutConflicts(overrides: ShortcutOverrides): ShortcutConflict[] {
  const byBinding = new Map<string, string[]>();
  for (const shortcut of DOCUMENT_SHORTCUTS) {
    const binding = effectiveBinding(shortcut, overrides);
    if (!binding) continue;
    byBinding.set(binding, [...(byBinding.get(binding) ?? []), shortcut.id]);
  }
  return [...byBinding.entries()]
    .filter(([binding, ids]) => ids.length > 1 && !CONTEXT_SHARED_BINDINGS.has(binding))
    .map(([binding, commandIds]) => ({ binding, commandIds }));
}
    .map(([binding, commandIds]) => ({ binding, commandIds }))
    .sort((a, b) => a.binding.localeCompare(b.binding));

/**
 * Assign `binding` to a command. With `steal`, every other command
 * holding the binding is unassigned (empty override); without it the
 * conflict is left in place for the caller to surface.
 */
export function assignShortcutBinding(
  overrides: ShortcutOverrides,
  commandId: string,
  binding: string,
  steal = false,
): ShortcutOverrides {
  const normalized = normalizeShortcutBinding(binding);
  if (!BY_ID.has(commandId) || !normalized) return overrides;
  const next = { ...overrides, [commandId]: normalized };
  if (steal) {
    for (const shortcut of DOCUMENT_SHORTCUTS) {
      if (shortcut.id !== commandId && effectiveBinding(shortcut, next) === normalized) {
        next[shortcut.id] = '';
      }
    }
  }
  return next;
}

export function removeShortcutBinding(
  overrides: ShortcutOverrides,
  commandId: string,
): ShortcutOverrides {
  if (!BY_ID.has(commandId)) return overrides;
  return { ...overrides, [commandId]: '' };
}

export function resetShortcutBinding(
  overrides: ShortcutOverrides,
  commandId: string,
): ShortcutOverrides {
  const next = { ...overrides };
  delete next[commandId];
  return next;
}

export function resetAllShortcutBindings(overrides: ShortcutOverrides): ShortcutOverrides {
  const next = { ...overrides };
  for (const shortcut of DOCUMENT_SHORTCUTS) delete next[shortcut.id];
  return next;
}

/** Drop unknown ids / invalid bindings from a stored override record. */
export function normalizeShortcutOverrides(raw: unknown): ShortcutOverrides {
  if (!raw || typeof raw !== 'object') return {};
  const next: ShortcutOverrides = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!BY_ID.has(id) || typeof value !== 'string') continue;
    if (value === '') next[id] = '';
    else {
      const normalized = normalizeShortcutBinding(value);
      if (normalized) next[id] = normalized;
    }
  }
  return next;
}

// ---- Per-template layer -------------------------------------------------

export const SHORTCUT_TEMPLATES_KEY = 'dockflow-document-shortcut-templates';
export const DEFAULT_TEMPLATE = 'Normal';

export interface ShortcutTemplateStore {
  active: string;
  templates: Record<string, ShortcutOverrides>;
}

export function normalizeShortcutTemplateStore(raw: unknown): ShortcutTemplateStore {
  const store: ShortcutTemplateStore = { active: DEFAULT_TEMPLATE, templates: {} };
  if (!raw || typeof raw !== 'object') return store;
  const record = raw as Record<string, unknown>;
  if (record.templates && typeof record.templates === 'object') {
    for (const [name, value] of Object.entries(record.templates as Record<string, unknown>)) {
      const trimmed = name.trim().slice(0, 60);
      if (trimmed && trimmed !== DEFAULT_TEMPLATE) {
        store.templates[trimmed] = normalizeShortcutOverrides(value);
      }
    }
  }
  if (typeof record.active === 'string' && store.templates[record.active]) {
    store.active = record.active;
  }
  return store;
}

export function loadShortcutTemplateStore(): ShortcutTemplateStore {
  try {
    return normalizeShortcutTemplateStore(
      JSON.parse(localStorage.getItem(SHORTCUT_TEMPLATES_KEY) ?? 'null'),
    );
  } catch {
    return normalizeShortcutTemplateStore(null);
  }
}

export function saveShortcutTemplateStore(store: ShortcutTemplateStore): void {
  try {
    localStorage.setItem(SHORTCUT_TEMPLATES_KEY, JSON.stringify(store));
  } catch {
    // Storage full/blocked: assignments stay in memory for the session.
  }
}

/** Settings overrides with the active template layer merged over them. */
export function mergedShortcutOverrides(settingsOverrides: ShortcutOverrides): ShortcutOverrides {
  const store = loadShortcutTemplateStore();
  const template = store.active === DEFAULT_TEMPLATE ? {} : (store.templates[store.active] ?? {});
  return { ...normalizeShortcutOverrides(settingsOverrides), ...template };
}

// ---- Labels / printing ----------------------------------------------------

const KEY_LABELS: Record<string, string> = {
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

/** Human label: `mod+shift+w` → `Ctrl+Shift+W` / `⇧⌘W`. */
export function formatShortcutBinding(binding: string, platform: ShortcutPlatform): string {
  if (!binding) return '';
  if (binding === 'alt') return platform === 'macos' ? '⌥' : 'Alt';
  const parts = binding.split('+').map((part) => {
    if (platform === 'macos') {
      if (part === 'mod') return '⌘';
      if (part === 'alt') return '⌥';
      if (part === 'shift') return '⇧';
    } else {
      if (part === 'mod') return 'Ctrl';
      if (part === 'alt') return 'Alt';
      if (part === 'shift') return 'Shift';
    }
    return KEY_LABELS[part] ?? part.toUpperCase();
  });
  return platform === 'macos' ? parts.join('') : parts.join('+');
}
    return KEY_LABELS[part] ?? (part.length === 1 ? part.toUpperCase() : part.toUpperCase());

/** Printable key-assignments listing, grouped by category. */
export function keyAssignmentsText(
  overrides: ShortcutOverrides,
  platform: ShortcutPlatform,
  locale: string,
  categoryLabel: (category: ShortcutCategory) => string,
): string {
  const lines: string[] = [];
  for (const category of SHORTCUT_CATEGORIES) {
    const rows = DOCUMENT_SHORTCUTS.filter((shortcut) => shortcut.category === category)
      .map((shortcut) => ({
        label: shortcutLabel(shortcut, locale),
        binding: formatShortcutBinding(effectiveBinding(shortcut, overrides), platform),
      }))
      .filter((row) => row.binding);
    if (!rows.length) continue;
    lines.push(categoryLabel(category));
    for (const row of rows) lines.push(`  ${row.binding.padEnd(18)} ${row.label}`);
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

/**
 * Ribbon keytips: unique 1–2 letter sequences per label, Word style —
 * first free letter of the label, then letter pairs from the label.
 */
export function keytipsFor(labels: string[]): string[] {
  const used = new Set<string>();
  return labels.map((label) => {
    const letters = label.toUpperCase().replace(/[^A-Z]/g, '');
    for (const letter of letters) {
      if (!used.has(letter)) {
        used.add(letter);
        return letter;
      }
    }
    for (let i = 0; i < letters.length; i += 1) {
      for (let j = 0; j < letters.length; j += 1) {
        const pair = `${letters[i]}${letters[j]}`;
        if (!used.has(pair)) {
          used.add(pair);
          return pair;
        }
      }
    }
    let fallback = 1;
    while (used.has(`K${fallback}`)) fallback += 1;
    const tip = `K${fallback}`;
    used.add(tip);
    return tip;
  });
}

// ---- Pure helpers the editor dispatch shares with tests -------------------

/** Word Ctrl+1/2/5 line-spacing multiples. */
export function lineSpacingForSlug(slug: string): number | null {
  if (slug === 'line-spacing-single') return 1;
  if (slug === 'line-spacing-double') return 2;
  if (slug === 'line-spacing-15') return 1.5;
  return null;
}

/** Hanging indent: first-line indent toggles to -1.27cm (0.5"). */
export const HANGING_INDENT_CM = -1.27;
export function hangingIndentAfter(currentCm: number | null, remove: boolean): number | null {
  if (remove) return null;
  return currentCm === HANGING_INDENT_CM ? null : HANGING_INDENT_CM;
}

/** Shift+F5: cycle the last three edit locations, newest first. */
export function lastEditCycleTarget(
  positions: number[],
  currentIndex: number,
): { position: number; index: number } | null {
  const recent = positions.slice(-3).reverse();
  if (!recent.length) return null;
  const index = (currentIndex + 1) % recent.length;
  return { position: recent[index] as number, index };
}
  return { position: recent[index], index };

/** Word-boundary offset in plain text (rebound Ctrl+arrows dispatch). */
export function wordBoundaryOffset(text: string, offset: number, direction: 1 | -1): number {
  const isWord = (char: string) => /[\p{L}\p{N}_]/u.test(char);
  let index = Math.min(Math.max(offset, 0), text.length);
  if (direction === 1) {
    while (index < text.length && !isWord(text[index])) index += 1;
    while (index < text.length && isWord(text[index])) index += 1;
  } else {
    while (index > 0 && !isWord(text[index - 1])) index -= 1;
    while (index > 0 && isWord(text[index - 1])) index -= 1;
  }
  return index;
}

export function shortcutCatalogue(): { total: number; byCategory: Record<string, number> } {
  const byCategory: Record<string, number> = {};
  for (const shortcut of DOCUMENT_SHORTCUTS) {
    byCategory[shortcut.category] = (byCategory[shortcut.category] ?? 0) + 1;
  }
  return { total: DOCUMENT_SHORTCUTS.length, byCategory };
}

// ---- Display-format assignments API ----------------------------------------
//
// The parallel §19 implementation that landed alongside the catalogue
// above spoke in display bindings (`Ctrl+Shift+W`) and per-template
// assignment records. Its surface is preserved here, adapted onto the
// canonical catalogue: ids are the catalogue command ids
// (`document.<slug>`), defaults render through formatShortcutBinding,
// and stored overrides keep the display format normalizeBinding emits.
const DISPLAY_MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift'] as const;
const DISPLAY_MODIFIER_ALIASES: Record<string, string> = {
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
/** Canonical display binding: modifiers Ctrl, Alt, Shift in order, key last. */
export function normalizeBinding(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parts = raw
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const modifiers = new Set<string>();
  let key: string | null = null;
  for (const part of parts) {
    const modifier = DISPLAY_MODIFIER_ALIASES[part.toLowerCase()];
    if (modifier) modifiers.add(modifier);
    else if (key === null) key = part.length === 1 ? part.toUpperCase() : part;
    else return null;
  }
  if (key === null) {
    // Bare Alt is the ribbon-keytips binding; other bare modifiers
    // are not assignable.
    return modifiers.size === 1 && modifiers.has('Alt') ? 'Alt' : null;
  const ordered = DISPLAY_MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier));
  return [...ordered, key].join('+');
}
/** macOS equivalent: Ctrl→Cmd, Alt→Option, F-keys unchanged. */
export function macBinding(binding: string): string {
  const normalized = normalizeBinding(binding);
  if (!normalized) return binding;
  return normalized
    .map((part) => (part === 'Ctrl' ? 'Cmd' : part === 'Alt' ? 'Option' : part))
    .join('+');
export interface ShortcutKeyEvent {
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  code?: string;
  key?: string;
const CODE_KEYS: Record<string, string> = {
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
/** DOM keydown shape → canonical display binding (layout-independent). */
export function bindingFromKeyboardEvent(event: ShortcutKeyEvent): string | null {
  const code = event.code ?? '';
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
  else if (/^F[0-9]{1,2}$/.test(code)) key = code;
  else if (CODE_KEYS[code]) key = CODE_KEYS[code];
  else if (event.key && event.key.length === 1) key = event.key.toUpperCase();
  if (!key) return null;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(key);
  return normalizeBinding(parts.join('+'));
/** template → shortcutId → display binding, or null when removed. */
export type ShortcutAssignments = Record<string, Record<string, string | null>>;
export interface ResolvedShortcut extends DocumentShortcut {
  /** English label (catalogue `labels.en`). */
  label: string;
  /** Canonical command id (the catalogue `id`). */
  command: string;
  /** Effective display binding, or null when the user removed it. */
  effectiveBinding: string | null;
  customized: boolean;
export function resolveAssignments(
  assignments: ShortcutAssignments,
  template: string,
): ResolvedShortcut[] {
  const overrides = assignments[template] ?? {};
  return DOCUMENT_SHORTCUTS.map((entry) => {
    const customized = entry.id in overrides;
    return {
      ...entry,
      label: entry.labels.en,
      command: entry.id,
      effectiveBinding: customized
        ? overrides[entry.id]
        : formatShortcutBinding(entry.binding, 'windows'),
      customized,
    };
  });
/** Display bindings claimed by more than one command in a template. */
export function shortcutConflicts(
): Array<{ binding: string; shortcutIds: string[] }> {
  const byBinding = new Map<string, string[]>();
  for (const entry of resolveAssignments(assignments, template)) {
    if (!entry.effectiveBinding) continue;
    const ids = byBinding.get(entry.effectiveBinding) ?? [];
    ids.push(entry.id);
    byBinding.set(entry.effectiveBinding, ids);
  return [...byBinding.entries()]
    .filter(([binding, ids]) => {
      if (ids.length <= 1) return false;
      // Display arrows (↑/↓) map back to registry key names so the
      // context-shared Alt+Shift+arrows stay conflict-free.
      const registry = normalizeShortcutBinding(
        binding.replace('↑', 'arrowup').replace('↓', 'arrowdown'),
      );
      return !CONTEXT_SHARED_BINDINGS.has(registry ?? '');
    })
    .map(([binding, shortcutIds]) => ({ binding, shortcutIds }))
    .sort((a, b) => a.binding.localeCompare(b.binding));
export function assignShortcut(
  shortcutId: string,
  binding: string,
): {
  assignments: ShortcutAssignments;
  conflicts: Array<{ binding: string; shortcutIds: string[] }>;
} {
  if (!normalized || !BY_ID.has(shortcutId)) {
    return { assignments, conflicts: shortcutConflicts(assignments, template) };
  const next: ShortcutAssignments = {
    ...assignments,
    [template]: { ...(assignments[template] ?? {}), [shortcutId]: normalized },
  };
  return { assignments: next, conflicts: shortcutConflicts(next, template) };
export function removeShortcut(
): ShortcutAssignments {
  if (!BY_ID.has(shortcutId)) return assignments;
  return {
    [template]: { ...(assignments[template] ?? {}), [shortcutId]: null },
export function resetShortcuts(
  const next = { ...assignments };
  delete next[template];
  return next;
export function serializeAssignments(assignments: ShortcutAssignments): string {
  return JSON.stringify(assignments);
export function deserializeAssignments(raw: unknown): ShortcutAssignments {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const result: ShortcutAssignments = {};
  for (const [template, overrides] of Object.entries(parsed as Record<string, unknown>)) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) continue;
    const clean: Record<string, string | null> = {};
    for (const [id, binding] of Object.entries(overrides as Record<string, unknown>)) {
      if (!BY_ID.has(id)) continue;
      if (binding === null) clean[id] = null;
      else {
        const normalized = normalizeBinding(binding);
        if (normalized) clean[id] = normalized;
      }
    if (Object.keys(clean).length > 0) result[template] = clean;
  return result;
/** Sorted listing for print-what key assignments (display bindings). */
export function printKeyAssignments(
  assignments: ShortcutAssignments = {},
  template = 'Normal',
): Array<{ keys: string; command: string }> {
  return resolveAssignments(assignments, template)
    .filter((entry) => entry.effectiveBinding)
    .map((entry) => ({
      keys: entry.effectiveBinding as string,
      command: `${entry.category}: ${entry.label}`,
    }))
    .sort((a, b) => a.keys.localeCompare(b.keys) || a.command.localeCompare(b.command));
/** Unique Alt keytip letter per label, first free letter wins. */
export function ribbonKeytips(labels: string[]): Record<string, string> {
  const used = new Set<string>();
  const tips: Record<string, string> = {};
  for (const label of labels) {
    const letters = label.toUpperCase().replace(/[^A-Z0-9]/g, '');
    let tip = [...letters].find((letter) => !used.has(letter));
    if (!tip) {
      tip = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].find((letter) => !used.has(letter));
    if (tip) {
      used.add(tip);
      tips[label] = tip;
  return tips;
export function searchShortcuts(query: string): DocumentShortcut[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...DOCUMENT_SHORTCUTS];
  return DOCUMENT_SHORTCUTS.filter((entry) => {
    const display = formatShortcutBinding(entry.binding, 'windows');
    return (
      entry.labels.en.toLowerCase().includes(needle) ||
      entry.labels.cs.toLowerCase().includes(needle) ||
      entry.labels.sk.toLowerCase().includes(needle) ||
      entry.category.toLowerCase().includes(needle) ||
      entry.binding.toLowerCase().includes(needle) ||
      display.toLowerCase().includes(needle) ||
      macBinding(display).toLowerCase().includes(needle)
    );
/** Command id for a display binding under a template, if any. */
export function commandForBinding(
): string | null {
  if (!normalized) return null;
  const hit = resolveAssignments(assignments, template).find(
    (entry) => entry.effectiveBinding === normalized,
  );
  return hit?.command ?? null;
