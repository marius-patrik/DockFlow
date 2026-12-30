/**
 * VS Code extension menus (parity §14, PLAN row 49): the
 * `contributes.menus` and `contributes.submenus` declarations —
 * menu locations (editor/context, explorer/context, view/title,
 * view/item/context, commandPalette, …), items bound to commands
 * or submenus, `when` visibility, `group` placement
 * (`navigation@1`, `inline`, named groups), and `alt` commands —
 * as a pure planning engine. Nothing here renders a menu or runs
 * extension code; a plan says exactly which items a host would
 * show, in which order, with separators between groups.
 *
 * Fail-closed with named issues: an unknown menu location (not a
 * known VS Code location and not a declared submenu), an item
 * with both or neither of command/submenu, a submenu reference
 * nobody declared, a submenu cycle, a malformed `when` clause or
 * `group`, an `alt` without a command or equal to it, and an
 * exact duplicate item are all reported by name and dropped,
 * never silently rendered half-formed. Group order follows
 * VS Code: `navigation` first, then the unnamed default group,
 * then named groups alphabetically; within a group, explicit
 * `@order` ascending (absent order last), then declaration order.
 * In `view/item/context` the `inline` group renders as inline
 * actions instead of menu rows. `commandPalette` visibility is
 * the same `when` mechanism (`"when": "false"` hides a command).
 */

import { whenClauseMatches } from './keybinding-when/evaluate-when-clause';
import { parseWhenClause } from './keybinding-when/parse-when-clause';
import type { ContextKeys } from './keybinding-when/when-clause-types';

export const MAX_MENU_ITEMS = 10_000;
export const MAX_SUBMENUS = 1_000;

/** Menu locations VS Code itself defines for `contributes.menus`. */
export const KNOWN_MENU_LOCATIONS = [
  'accounts/context',
  'commandPalette',
  'comments/comment/context',
  'comments/comment/title',
  'comments/commentThread/title',
  'debug/callstack/context',
  'debug/toolBar',
  'debug/variables/context',
  'debug/watch/context',
  'editor/context',
  'editor/lineNumber/context',
  'editor/title',
  'editor/title/context',
  'explorer/context',
  'manage/context',
  'notebook/cell/execute',
  'notebook/cell/title',
  'notebook/toolbar',
  'scm/resource/context',
  'scm/resourceGroup/context',
  'scm/sourceControl/title',
  'scm/title',
  'statusBar/remoteIndicator',
  'terminal/context',
  'terminal/title/context',
  'testing/item/context',
  'timeline/item/context',
  'view/item/context',
  'view/title',
  'webview/context',
] as const;

export type MenuIssueCode =
  | 'invalid-extension-id'
  | 'unknown-menu-location'
  | 'invalid-menu-item'
  | 'invalid-command-id'
  | 'undeclared-submenu'
  | 'invalid-submenu'
  | 'duplicate-submenu-id'
  | 'submenu-cycle'
  | 'invalid-when-clause'
  | 'invalid-group'
  | 'invalid-alt'
  | 'duplicate-menu-item'
  | 'too-many-menu-items'
  | 'too-many-submenus';

export interface MenuIssue {
  code: MenuIssueCode;
  extensionId: string;
  menuId?: string | undefined;
  message: string;
}

export interface DeclaredSubmenu {
  id: string;
  extensionId: string;
  label: string;
  icon?: string | undefined;
}

export interface DeclaredMenuItem {
  extensionId: string;
  menuId: string;
  /** Exactly one of command / submenu is set. */
  command?: string | undefined;
  submenu?: string | undefined;
  /** Command shown instead while the alt modifier is held. */
  alt?: string | undefined;
  /** Raw when-clause, validated at parse time. */
  when?: string | undefined;
  /** Group name; '' is the unnamed default group. */
  group: string;
  /** Explicit `@order` within the group, if declared. */
  order?: number | undefined;
  /** Global declaration sequence, the final sort tiebreak. */
  sequence: number;
}

export interface ParsedExtensionMenus {
  /** Items by menu location / submenu id, declaration order. */
  itemsByMenu: Record<string, DeclaredMenuItem[]>;
  submenus: Record<string, DeclaredSubmenu>;
  issues: MenuIssue[];
}

export interface ExtensionMenusInput {
  extensionId: string;
  /** Raw `contributes.menus` value: location → item array. */
  menus?: unknown;
  /** Raw `contributes.submenus` value: declaration array. */
  submenus?: unknown;
}

const EXTENSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*\.[A-Za-z0-9][A-Za-z0-9_-]*$/;
const COMMAND_ID_PATTERN = /^_?[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*$/;
const GROUP_PATTERN = /^([A-Za-z0-9_.-]*)(?:@(-?\d+(?:\.\d+)?))?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export function isValidMenuCommandId(id: unknown): id is string {
  return typeof id === 'string' && id.length <= 300 && COMMAND_ID_PATTERN.test(id);
}

/** Parse a `group` value (`navigation@1`, `inline`, `2_workspace`). */
export function parseMenuGroup(
  raw: unknown,
): { group: string; order?: number | undefined } | 'invalid' {
  if (raw === undefined) return { group: '' };
  if (typeof raw !== 'string') return 'invalid';
  const match = GROUP_PATTERN.exec(raw.trim());
  if (!match) return 'invalid';
  const group = match[1] ?? '';
  if (group === '' && match[2] === undefined) return 'invalid';
  return match[2] === undefined ? { group } : { group, order: Number(match[2]) };
}

function parseSubmenus(
  extensions: ExtensionMenusInput[],
  issues: MenuIssue[],
): Record<string, DeclaredSubmenu> {
  const submenus: Record<string, DeclaredSubmenu> = {};
  let count = 0;
  for (const ext of extensions) {
    if (!EXTENSION_ID_PATTERN.test(ext.extensionId ?? '')) continue;
    if (ext.submenus === undefined) continue;
    if (!Array.isArray(ext.submenus)) {
      issues.push({
        code: 'invalid-submenu',
        extensionId: ext.extensionId,
        message: 'contributes.submenus must be an array',
      });
      continue;
    }
    for (const raw of ext.submenus) {
      if (count >= MAX_SUBMENUS) {
        issues.push({
          code: 'too-many-submenus',
          extensionId: ext.extensionId,
          message: `more than ${MAX_SUBMENUS} submenus declared`,
        });
        return submenus;
      }
      const id = isRecord(raw) ? nonEmptyString(raw.id) : undefined;
      const label = isRecord(raw) ? nonEmptyString(raw.label) : undefined;
      if (!id || !label || (KNOWN_MENU_LOCATIONS as readonly string[]).includes(id)) {
        issues.push({
          code: 'invalid-submenu',
          extensionId: ext.extensionId,
          ...(id ? { menuId: id } : {}),
          message: 'submenu needs a non-location id and a label',
        });
        continue;
      }
      if (submenus[id]) {
        issues.push({
          code: 'duplicate-submenu-id',
          extensionId: ext.extensionId,
          menuId: id,
          message: `submenu '${id}' already declared by ${submenus[id].extensionId}`,
        });
        continue;
      }
      const icon = isRecord(raw) ? nonEmptyString(raw.icon) : undefined;
      submenus[id] = { id, extensionId: ext.extensionId, label, ...(icon ? { icon } : {}) };
      count += 1;
    }
  }
  return submenus;
}

function parseItem(
  ext: ExtensionMenusInput,
  menuId: string,
  raw: unknown,
  sequence: number,
  submenus: Record<string, DeclaredSubmenu>,
  issues: MenuIssue[],
): DeclaredMenuItem | undefined {
  const fail = (code: MenuIssueCode, message: string): undefined => {
    issues.push({ code, extensionId: ext.extensionId, menuId, message });
    return undefined;
  };
  if (!isRecord(raw)) return fail('invalid-menu-item', 'menu item must be an object');
  const command = nonEmptyString(raw.command);
  const submenu = nonEmptyString(raw.submenu);
  if ((command === undefined) === (submenu === undefined)) {
    return fail('invalid-menu-item', 'menu item needs exactly one of command / submenu');
  }
  if (command !== undefined && !isValidMenuCommandId(command)) {
    return fail('invalid-command-id', `invalid command id '${command}'`);
  }
  if (submenu !== undefined && !submenus[submenu]) {
    return fail('undeclared-submenu', `submenu '${submenu}' is not declared`);
  }
  let alt: string | undefined;
  if (raw.alt !== undefined) {
    alt = nonEmptyString(raw.alt);
    if (!alt || command === undefined || alt === command || !isValidMenuCommandId(alt)) {
      return fail('invalid-alt', 'alt must be a different valid command beside command');
    }
  }
  let when: string | undefined;
  if (raw.when !== undefined) {
    when = nonEmptyString(raw.when);
    if (!when || !parseWhenClause(when).ok) {
      return fail('invalid-when-clause', `invalid when clause '${String(raw.when)}'`);
    }
  }
  const parsedGroup = parseMenuGroup(raw.group);
  if (parsedGroup === 'invalid') {
    return fail('invalid-group', `invalid group '${String(raw.group)}'`);
  }
  return {
    extensionId: ext.extensionId,
    menuId,
    ...(command ? { command } : {}),
    ...(submenu ? { submenu } : {}),
    ...(alt ? { alt } : {}),
    ...(when ? { when } : {}),
    group: parsedGroup.group,
    ...(parsedGroup.order !== undefined ? { order: parsedGroup.order } : {}),
    sequence,
  };
}

/** Submenu ids reachable from themselves, directly or transitively. */
function cyclicSubmenus(itemsByMenu: Record<string, DeclaredMenuItem[]>): Set<string> {
  const edges = new Map<string, string[]>();
  for (const [menuId, items] of Object.entries(itemsByMenu)) {
    edges.set(
      menuId,
      items.flatMap((item) => (item.submenu ? [item.submenu] : [])),
    );
  }
  const cyclic = new Set<string>();
  for (const start of edges.keys()) {
    const seen = new Set<string>();
    const stack = [...(edges.get(start) ?? [])];
    while (stack.length > 0) {
      const next = stack.pop() as string;
      if (next === start) {
        cyclic.add(start);
        break;
      }
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...(edges.get(next) ?? []));
    }
  }
  return cyclic;
}

export function parseExtensionMenus(extensions: ExtensionMenusInput[]): ParsedExtensionMenus {
  const issues: MenuIssue[] = [];
  const submenus = parseSubmenus(extensions, issues);
  const itemsByMenu: Record<string, DeclaredMenuItem[]> = {};
  const seenItems = new Set<string>();
  let sequence = 0;
  let total = 0;
  for (const ext of extensions) {
    if (!EXTENSION_ID_PATTERN.test(ext.extensionId ?? '')) {
      issues.push({
        code: 'invalid-extension-id',
        extensionId: String(ext.extensionId ?? ''),
        message: `invalid extension id '${String(ext.extensionId ?? '')}'`,
      });
      continue;
    }
    if (ext.menus === undefined) continue;
    if (!isRecord(ext.menus)) {
      issues.push({
        code: 'invalid-menu-item',
        extensionId: ext.extensionId,
        message: 'contributes.menus must be an object keyed by menu location',
      });
      continue;
    }
    for (const [menuId, rawItems] of Object.entries(ext.menus)) {
      const known =
        (KNOWN_MENU_LOCATIONS as readonly string[]).includes(menuId) ||
        submenus[menuId] !== undefined;
      if (!known) {
        issues.push({
          code: 'unknown-menu-location',
          extensionId: ext.extensionId,
          menuId,
          message: `'${menuId}' is not a VS Code menu location or declared submenu`,
        });
        continue;
      }
      if (!Array.isArray(rawItems)) {
        issues.push({
          code: 'invalid-menu-item',
          extensionId: ext.extensionId,
          menuId,
          message: `menus['${menuId}'] must be an array`,
        });
        continue;
      }
      for (const raw of rawItems) {
        if (total >= MAX_MENU_ITEMS) {
          issues.push({
            code: 'too-many-menu-items',
            extensionId: ext.extensionId,
            menuId,
            message: `more than ${MAX_MENU_ITEMS} menu items declared`,
          });
          return { itemsByMenu, submenus, issues };
        }
        const item = parseItem(ext, menuId, raw, sequence, submenus, issues);
        sequence += 1;
        if (!item) continue;
        const key = [
          item.extensionId,
          item.menuId,
          item.command ?? `submenu:${item.submenu}`,
          item.when ?? '',
          item.group,
          item.order ?? '',
        ].join('\n');
        if (seenItems.has(key)) {
          issues.push({
            code: 'duplicate-menu-item',
            extensionId: ext.extensionId,
            menuId,
            message: `duplicate menu item '${item.command ?? item.submenu}' in '${menuId}'`,
          });
          continue;
        }
        seenItems.add(key);
        total += 1;
        if (!itemsByMenu[menuId]) itemsByMenu[menuId] = [];
        itemsByMenu[menuId].push(item);
      }
    }
  }
  for (const menuId of cyclicSubmenus(itemsByMenu)) {
    issues.push({
      code: 'submenu-cycle',
      extensionId: submenus[menuId]?.extensionId ?? '',
      menuId,
      message: `submenu '${menuId}' contains itself; its items are dropped`,
    });
    delete itemsByMenu[menuId];
  }
  return { itemsByMenu, submenus, issues };
}

export type ResolvedMenuEntry =
  | {
      kind: 'item';
      extensionId: string;
      command?: string | undefined;
      submenu?: string | undefined;
      submenuLabel?: string | undefined;
      group: string;
      /** True for `inline` items in view/item/context. */
      inline: boolean;
      /** True when the alt command replaced the declared command. */
      altApplied: boolean;
    }
  | { kind: 'separator'; group: string };

function groupRank(group: string): [number, string] {
  if (group === 'navigation') return [0, ''];
  if (group === '') return [1, ''];
  return [2, group];
}

function compareItems(a: DeclaredMenuItem, b: DeclaredMenuItem): number {
  const [rankA, nameA] = groupRank(a.group);
  const [rankB, nameB] = groupRank(b.group);
  if (rankA !== rankB) return rankA - rankB;
  if (nameA !== nameB) return nameA < nameB ? -1 : 1;
  const orderA = a.order ?? Number.POSITIVE_INFINITY;
  const orderB = b.order ?? Number.POSITIVE_INFINITY;
  if (orderA !== orderB) return orderA - orderB;
  return a.sequence - b.sequence;
}

/**
 * The items a host would show for one menu location (or submenu)
 * in one context: when-filtered, alt-substituted, group-ordered,
 * with a separator entry between consecutive groups.
 */
export function resolveMenu(
  parsed: ParsedExtensionMenus,
  menuId: string,
  context: ContextKeys = {},
  options: { altPressed?: boolean | undefined } = {},
): ResolvedMenuEntry[] {
  const visible = (parsed.itemsByMenu[menuId] ?? [])
    .filter((item) => whenClauseMatches(item.when, context))
    .sort(compareItems);
  const entries: ResolvedMenuEntry[] = [];
  let previousGroup: string | undefined;
  for (const item of visible) {
    if (previousGroup !== undefined && item.group !== previousGroup) {
      entries.push({ kind: 'separator', group: item.group });
    }
    previousGroup = item.group;
    const altApplied = Boolean(options.altPressed && item.alt);
    entries.push({
      kind: 'item',
      extensionId: item.extensionId,
      ...(item.command ? { command: altApplied ? item.alt : item.command } : {}),
      ...(item.submenu
        ? { submenu: item.submenu, submenuLabel: parsed.submenus[item.submenu]?.label }
        : {}),
      group: item.group,
      inline: menuId === 'view/item/context' && item.group === 'inline',
      altApplied,
    });
  }
  return entries;
}

/** Commands visible in the command palette for one context. */
export function commandPaletteCommands(
  parsed: ParsedExtensionMenus,
  context: ContextKeys = {},
): string[] {
  return resolveMenu(parsed, 'commandPalette', context).flatMap((entry) =>
    entry.kind === 'item' && entry.command ? [entry.command] : [],
  );
}

export interface PlanExtensionMenusInput {
  extensions: ExtensionMenusInput[];
  /** Menu locations / submenu ids to resolve. */
  resolve?: string[] | undefined;
  context?: ContextKeys | undefined;
  altPressed?: boolean | undefined;
}

export interface ExtensionMenusPlan {
  issues: MenuIssue[];
  submenus: DeclaredSubmenu[];
  /** Declared item count per menu location / submenu id. */
  itemCounts: Record<string, number>;
  resolved: Record<string, ResolvedMenuEntry[]>;
  paletteCommands: string[];
}

/** Top-level plan for the settings procedure: parse + resolve. */
export function planExtensionMenus(input: PlanExtensionMenusInput): ExtensionMenusPlan {
  const parsed = parseExtensionMenus(input.extensions);
  const context = input.context ?? {};
  const resolved: Record<string, ResolvedMenuEntry[]> = {};
  for (const menuId of input.resolve ?? []) {
    resolved[menuId] = resolveMenu(parsed, menuId, context, {
      altPressed: input.altPressed,
    });
  }
  return {
    issues: parsed.issues,
    submenus: Object.values(parsed.submenus),
    itemCounts: Object.fromEntries(
      Object.entries(parsed.itemsByMenu).map(([menuId, items]) => [menuId, items.length]),
    ),
    resolved,
    paletteCommands: commandPaletteCommands(parsed, context),
  };
}
