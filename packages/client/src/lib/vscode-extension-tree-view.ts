/**
 * VS Code extension Tree View (parity §3/§14, PLAN row 49).
 *
 * Pure engine for `window.createTreeView(viewId, options)` /
 * `window.registerTreeDataProvider(viewId, provider)`: raw
 * `TreeItem` tree normalisation (fail-closed by name), visible-row
 * projection from expansion state, selection (single /
 * `canSelectMany`), checkbox state (managed cascade unless
 * `manageCheckboxStateManually`), reveal, keyboard focus movement,
 * title/description/message/badge, visibility, activation command
 * resolution, and provider refresh preserving surviving state.
 * Events are returned as data (`onDidExpandElement`,
 * `onDidChangeSelection`, ... equivalents). Nothing is rendered,
 * no `TreeDataProvider.getChildren` is called (a collapsible item
 * with no supplied children is a lazy node), and no extension is
 * dispatched to; wiring this into a live sidebar view remains.
 */

export type TreeCollapsibleState = 'none' | 'collapsed' | 'expanded';
export type TreeCheckboxState = 'checked' | 'unchecked';

export interface ExtensionTreeCommand {
  id: string;
  title?: string | undefined;
  argumentsCount: number;
}

export interface ExtensionTreeItem {
  id: string;
  label: string;
  /** Half-open [start, end) highlight ranges inside `label`. */
  highlights: [number, number][];
  description?: string | undefined;
  tooltip?: string | undefined;
  /** String path, `theme:<id>`, or `light:<path>|dark:<path>`. */
  icon?: string | undefined;
  contextValue?: string | undefined;
  resourceUri?: string | undefined;
  accessibilityLabel?: string | undefined;
  collapsibleState: TreeCollapsibleState;
  command?: ExtensionTreeCommand | undefined;
  checkboxState?: TreeCheckboxState | undefined;
  checkboxTooltip?: string | undefined;
  parentId: string | null;
  depth: number;
  /** Collapsible but no children supplied: provider would be asked. */
  lazyChildren: boolean;
  children: ExtensionTreeItem[];
}

export interface ExtensionTreeBadge {
  value: number;
  tooltip?: string | undefined;
}

export interface ExtensionTreeViewOptions {
  showCollapseAll: boolean;
  canSelectMany: boolean;
  manageCheckboxStateManually: boolean;
  title?: string | undefined;
  description?: string | undefined;
  message?: string | undefined;
  badge?: ExtensionTreeBadge | undefined;
}

export type ExtensionTreeRefusalCode =
  | 'invalid-view-id'
  | 'invalid-option'
  | 'invalid-payload'
  | 'invalid-label'
  | 'invalid-id'
  | 'invalid-highlights'
  | 'invalid-collapsible-state'
  | 'invalid-checkbox-state'
  | 'invalid-command'
  | 'invalid-badge'
  | 'children-on-leaf'
  | 'duplicate-id'
  | 'too-many-items'
  | 'too-deep'
  | 'unknown-item'
  | 'item-not-visible'
  | 'not-collapsible'
  | 'collapse-all-not-shown'
  | 'multi-select-not-allowed'
  | 'no-checkbox'
  | 'reveal-still-hidden'
  | 'invalid-move'
  | 'invalid-operation';

export interface ExtensionTreeRefusal {
  code: ExtensionTreeRefusalCode;
  detail: string;
  id?: string | undefined;
}

export type ExtensionTreeOperation =
  | { type: 'expand'; id: string }
  | { type: 'collapse'; id: string }
  | { type: 'toggle'; id: string }
  | { type: 'expandAll' }
  | { type: 'collapseAll' }
  | { type: 'select'; ids: string[] }
  | { type: 'toggleSelect'; id: string }
  | { type: 'setCheckbox'; id: string; checked: boolean }
  | {
      type: 'reveal';
      id: string;
      select?: boolean | undefined;
      focus?: boolean | undefined;
      expand?: boolean | number | undefined;
    }
  | { type: 'activate'; id: string }
  | { type: 'moveFocus'; delta: number }
  | { type: 'focusFirst' }
  | { type: 'focusLast' }
  | { type: 'setTitle'; title?: string | undefined }
  | { type: 'setDescription'; description?: string | undefined }
  | { type: 'setMessage'; message?: string | undefined }
  | { type: 'setBadge'; badge?: ExtensionTreeBadge | null | undefined }
  | { type: 'setVisible'; visible: boolean }
  | { type: 'refresh'; nodes: unknown[] };

export type ExtensionTreeEvent =
  | { type: 'expanded'; id: string }
  | { type: 'collapsed'; id: string }
  | { type: 'selectionChanged'; ids: string[] }
  | { type: 'checkboxChanged'; ids: string[] }
  | { type: 'visibilityChanged'; visible: boolean }
  | { type: 'focused'; id: string }
  | { type: 'activated'; id: string; commandId?: string | undefined }
  | { type: 'refreshed'; keptIds: string[]; droppedIds: string[] };

export interface ExtensionTreeRow {
  id: string;
  label: string;
  highlights: [number, number][];
  description?: string | undefined;
  tooltip?: string | undefined;
  icon?: string | undefined;
  contextValue?: string | undefined;
  resourceUri?: string | undefined;
  accessibilityLabel?: string | undefined;
  depth: number;
  parentId: string | null;
  hasChildren: boolean;
  lazyChildren: boolean;
  expanded: boolean;
  selected: boolean;
  focused: boolean;
  checkboxState?: TreeCheckboxState | undefined;
  command?: ExtensionTreeCommand | undefined;
}

export interface ExtensionTreeViewSurface {
  viewId: string;
  options: ExtensionTreeViewOptions;
  visible: boolean;
  /** Visible rows in depth-first preorder. */
  rows: ExtensionTreeRow[];
  /** Every normalised item, depth-first preorder, children omitted. */
  itemIds: string[];
  expandedIds: string[];
  selectionIds: string[];
  checkedIds: string[];
  focusedId: string | null;
  events: ExtensionTreeEvent[];
  refusals: ExtensionTreeRefusal[];
  counts: {
    total: number;
    roots: number;
    visibleRows: number;
    expanded: number;
    selected: number;
    checked: number;
    maxDepth: number;
  };
}

export const MAX_TREE_ITEMS = 10_000;
export const MAX_TREE_DEPTH = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(
  raw: Record<string, unknown>,
  key: string,
): { value?: string | undefined; invalid: boolean } {
  const value = raw[key];
  if (value === undefined) return { invalid: false };
  if (typeof value !== 'string') return { invalid: true };
  return { value, invalid: false };
}

function parseBadge(raw: unknown): { badge?: ExtensionTreeBadge | undefined; invalid: boolean } {
  if (raw === undefined || raw === null) return { invalid: false };
  if (!isRecord(raw)) return { invalid: true };
  const value = raw.value;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return { invalid: true };
  }
  const tooltip = optionalString(raw, 'tooltip');
  if (tooltip.invalid) return { invalid: true };
  return { badge: { value, tooltip: tooltip.value }, invalid: false };
}

export function normalizeTreeViewOptions(raw: unknown): {
  options: ExtensionTreeViewOptions;
  refusals: ExtensionTreeRefusal[];
} {
  const options: ExtensionTreeViewOptions = {
    showCollapseAll: false,
    canSelectMany: false,
    manageCheckboxStateManually: false,
  };
  const refusals: ExtensionTreeRefusal[] = [];
  if (raw === undefined) return { options, refusals };
  if (!isRecord(raw)) {
    refusals.push({ code: 'invalid-option', detail: 'options is not an object' });
    return { options, refusals };
  }
  for (const key of ['showCollapseAll', 'canSelectMany', 'manageCheckboxStateManually'] as const) {
    const value = raw[key];
    if (value === undefined) continue;
    if (typeof value !== 'boolean') {
      refusals.push({ code: 'invalid-option', detail: `option ${key} must be a boolean` });
      continue;
    }
    options[key] = value;
  }
  for (const key of ['title', 'description', 'message'] as const) {
    const value = optionalString(raw, key);
    if (value.invalid) {
      refusals.push({ code: 'invalid-option', detail: `option ${key} must be a string` });
      continue;
    }
    options[key] = value.value;
  }
  const badge = parseBadge(raw.badge);
  if (badge.invalid) {
    refusals.push({
      code: 'invalid-badge',
      detail: 'badge must be { value: non-negative integer, tooltip?: string }',
    });
  } else {
    options.badge = badge.badge;
  }
  return { options, refusals };
}

function parseLabel(
  raw: Record<string, unknown>,
): { label: string; highlights: [number, number][] } | { refusal: ExtensionTreeRefusal } {
  const value = raw.label;
  if (typeof value === 'string') {
    if (value.trim() === '') {
      return { refusal: { code: 'invalid-label', detail: 'item label is empty' } };
    }
    return { label: value, highlights: [] };
  }
  if (isRecord(value) && typeof value.label === 'string' && value.label.trim() !== '') {
    const label = value.label;
    const rawHighlights = value.highlights;
    if (rawHighlights === undefined) return { label, highlights: [] };
    if (!Array.isArray(rawHighlights)) {
      return {
        refusal: { code: 'invalid-highlights', detail: `item "${label}" highlights not an array` },
      };
    }
    const highlights: [number, number][] = [];
    let previousEnd = 0;
    for (const range of rawHighlights) {
      if (
        !Array.isArray(range) ||
        range.length !== 2 ||
        typeof range[0] !== 'number' ||
        typeof range[1] !== 'number' ||
        !Number.isInteger(range[0]) ||
        !Number.isInteger(range[1]) ||
        range[0] < previousEnd ||
        range[1] <= range[0] ||
        range[1] > label.length
      ) {
        return {
          refusal: {
            code: 'invalid-highlights',
            detail: `item "${label}" highlights must be sorted non-overlapping [start, end) inside the label`,
          },
        };
      }
      highlights.push([range[0], range[1]]);
      previousEnd = range[1];
    }
    return { label, highlights };
  }
  return { refusal: { code: 'invalid-label', detail: 'item has no usable label' } };
}

function parseCollapsible(
  raw: Record<string, unknown>,
  label: string,
): { state?: TreeCollapsibleState | undefined } | { refusal: ExtensionTreeRefusal } {
  const value = raw.collapsibleState;
  if (value === undefined) return {};
  if (value === 0 || value === 'none') return { state: 'none' };
  if (value === 1 || value === 'collapsed') return { state: 'collapsed' };
  if (value === 2 || value === 'expanded') return { state: 'expanded' };
  return {
    refusal: {
      code: 'invalid-collapsible-state',
      detail: `item "${label}" collapsibleState must be 0/1/2 or none/collapsed/expanded`,
    },
  };
}

function parseCheckbox(
  raw: Record<string, unknown>,
  label: string,
):
  | {
      state?: TreeCheckboxState | undefined;
      tooltip?: string | undefined;
    }
  | { refusal: ExtensionTreeRefusal } {
  const value = raw.checkboxState;
  if (value === undefined) return {};
  const stateOf = (v: unknown): TreeCheckboxState | null =>
    v === 1 || v === 'checked' ? 'checked' : v === 0 || v === 'unchecked' ? 'unchecked' : null;
  const direct = stateOf(value);
  if (direct) return { state: direct };
  if (isRecord(value)) {
    const state = stateOf(value.state);
    const tooltip = optionalString(value, 'tooltip');
    if (state && !tooltip.invalid) return { state, tooltip: tooltip.value };
  }
  return {
    refusal: {
      code: 'invalid-checkbox-state',
      detail: `item "${label}" checkboxState must be 0/1, checked/unchecked, or { state, tooltip? }`,
    },
  };
}

function parseCommand(
  raw: Record<string, unknown>,
  label: string,
): { command?: ExtensionTreeCommand | undefined } | { refusal: ExtensionTreeRefusal } {
  const value = raw.command;
  if (value === undefined) return {};
  if (typeof value === 'string' && value.trim() !== '') {
    return { command: { id: value, argumentsCount: 0 } };
  }
  if (isRecord(value) && typeof value.command === 'string' && value.command.trim() !== '') {
    const title = optionalString(value, 'title');
    const args = value.arguments;
    if (title.invalid || (args !== undefined && !Array.isArray(args))) {
      return {
        refusal: {
          code: 'invalid-command',
          detail: `item "${label}" command title must be a string and arguments an array`,
        },
      };
    }
    return {
      command: {
        id: value.command,
        title: title.value,
        argumentsCount: Array.isArray(args) ? args.length : 0,
      },
    };
  }
  return {
    refusal: {
      code: 'invalid-command',
      detail: `item "${label}" command must be an id string or { command, title?, arguments? }`,
    },
  };
}

function parseIcon(raw: Record<string, unknown>): { icon?: string | undefined; invalid: boolean } {
  const value = raw.iconPath ?? raw.icon;
  if (value === undefined) return { invalid: false };
  if (typeof value === 'string' && value !== '') return { icon: value, invalid: false };
  if (isRecord(value)) {
    if (typeof value.id === 'string' && value.id !== '') {
      return { icon: `theme:${value.id}`, invalid: false };
    }
    if (typeof value.light === 'string' && typeof value.dark === 'string') {
      return { icon: `light:${value.light}|dark:${value.dark}`, invalid: false };
    }
  }
  return { invalid: true };
}

function parseResourceUri(raw: Record<string, unknown>): {
  resourceUri?: string | undefined;
  invalid: boolean;
} {
  const value = raw.resourceUri;
  if (value === undefined) return { invalid: false };
  if (typeof value === 'string' && value !== '') return { resourceUri: value, invalid: false };
  if (
    isRecord(value) &&
    typeof value.scheme === 'string' &&
    value.scheme !== '' &&
    typeof value.path === 'string'
  ) {
    return { resourceUri: `${value.scheme}:${value.path}`, invalid: false };
  }
  return { invalid: true };
}

interface NormalizeContext {
  seen: Set<string>;
  refusals: ExtensionTreeRefusal[];
  count: number;
}

function normalizeNode(
  raw: unknown,
  parentId: string | null,
  depth: number,
  index: number,
  ctx: NormalizeContext,
): ExtensionTreeItem | null {
  if (ctx.count >= MAX_TREE_ITEMS) {
    ctx.refusals.push({ code: 'too-many-items', detail: `tree exceeds ${MAX_TREE_ITEMS} items` });
    return null;
  }
  if (depth > MAX_TREE_DEPTH) {
    ctx.refusals.push({ code: 'too-deep', detail: `tree exceeds depth ${MAX_TREE_DEPTH}` });
    return null;
  }
  if (!isRecord(raw)) {
    ctx.refusals.push({ code: 'invalid-payload', detail: 'tree item is not an object' });
    return null;
  }
  const parsedLabel = parseLabel(raw);
  if ('refusal' in parsedLabel) {
    ctx.refusals.push(parsedLabel.refusal);
    return null;
  }
  const { label, highlights } = parsedLabel;
  const idRaw = raw.id;
  if (idRaw !== undefined && (typeof idRaw !== 'string' || idRaw.trim() === '')) {
    ctx.refusals.push({
      code: 'invalid-id',
      detail: `item "${label}" has a non-string or empty id`,
    });
    return null;
  }
  const id = typeof idRaw === 'string' ? idRaw : `${parentId ?? ''}/${label}[${index}]`;
  if (ctx.seen.has(id)) {
    ctx.refusals.push({ code: 'duplicate-id', detail: `duplicate tree item id "${id}"`, id });
    return null;
  }
  const collapsible = parseCollapsible(raw, label);
  const checkbox = parseCheckbox(raw, label);
  const command = parseCommand(raw, label);
  for (const parsed of [collapsible, checkbox, command]) {
    if ('refusal' in parsed) {
      ctx.refusals.push({ ...parsed.refusal, id });
      return null;
    }
  }
  const icon = parseIcon(raw);
  const resource = parseResourceUri(raw);
  const contextValue = optionalString(raw, 'contextValue');
  const accessibility = isRecord(raw.accessibilityInformation)
    ? optionalString(raw.accessibilityInformation, 'label')
    : { value: undefined, invalid: raw.accessibilityInformation !== undefined };
  const tooltipRaw = raw.tooltip;
  const tooltip =
    typeof tooltipRaw === 'string'
      ? { value: tooltipRaw, invalid: false }
      : isRecord(tooltipRaw)
        ? optionalString(tooltipRaw, 'value')
        : { value: undefined, invalid: tooltipRaw !== undefined };
  const descriptionRaw = raw.description;
  const description =
    typeof descriptionRaw === 'string'
      ? { value: descriptionRaw, invalid: false }
      : descriptionRaw === true
        ? { value: resource.resourceUri, invalid: false }
        : { value: undefined, invalid: descriptionRaw !== undefined && descriptionRaw !== false };
  if (
    icon.invalid ||
    resource.invalid ||
    contextValue.invalid ||
    accessibility.invalid ||
    tooltip.invalid ||
    description.invalid
  ) {
    ctx.refusals.push({
      code: 'invalid-payload',
      detail: `item "${label}" has an invalid icon/resourceUri/contextValue/tooltip/description/accessibilityInformation`,
      id,
    });
    return null;
  }
  const rawChildren = raw.children;
  if (rawChildren !== undefined && !Array.isArray(rawChildren)) {
    ctx.refusals.push({
      code: 'invalid-payload',
      detail: `item "${label}" children must be an array`,
      id,
    });
    return null;
  }
  ctx.seen.add(id);
  ctx.count += 1;
  const children: ExtensionTreeItem[] = [];
  for (const [childIndex, child] of (rawChildren ?? []).entries()) {
    const normalized = normalizeNode(child, id, depth + 1, childIndex, ctx);
    if (normalized) children.push(normalized);
  }
  let collapsibleState: TreeCollapsibleState =
    'state' in collapsible && collapsible.state
      ? collapsible.state
      : children.length > 0
        ? 'collapsed'
        : 'none';
  if (collapsibleState === 'none' && children.length > 0) {
    ctx.refusals.push({
      code: 'children-on-leaf',
      detail: `item "${label}" is collapsibleState none but has children; treated as collapsed`,
      id,
    });
    collapsibleState = 'collapsed';
  }
  return {
    id,
    label,
    highlights,
    description: description.value,
    tooltip: tooltip.value,
    icon: icon.icon,
    contextValue: contextValue.value,
    resourceUri: resource.resourceUri,
    accessibilityLabel: accessibility.value,
    collapsibleState,
    command: 'command' in command ? command.command : undefined,
    checkboxState: 'state' in checkbox ? checkbox.state : undefined,
    checkboxTooltip: 'tooltip' in checkbox ? checkbox.tooltip : undefined,
    parentId,
    depth,
    lazyChildren: collapsibleState !== 'none' && rawChildren === undefined,
    children,
  };
}

export function normalizeTreeItems(nodes: unknown[]): {
  roots: ExtensionTreeItem[];
  refusals: ExtensionTreeRefusal[];
} {
  const ctx: NormalizeContext = { seen: new Set(), refusals: [], count: 0 };
  const roots: ExtensionTreeItem[] = [];
  for (const [index, node] of nodes.entries()) {
    const normalized = normalizeNode(node, null, 0, index, ctx);
    if (normalized) roots.push(normalized);
  }
  return { roots, refusals: ctx.refusals };
}

function flatten(roots: ExtensionTreeItem[]): ExtensionTreeItem[] {
  const out: ExtensionTreeItem[] = [];
  const walk = (items: ExtensionTreeItem[]): void => {
    for (const item of items) {
      out.push(item);
      walk(item.children);
    }
  };
  walk(roots);
  return out;
}

export function planExtensionTreeView(input: {
  viewId: unknown;
  nodes: unknown[];
  options?: unknown;
  operations?: ExtensionTreeOperation[] | undefined;
}): ExtensionTreeViewSurface {
  const refusals: ExtensionTreeRefusal[] = [];
  const events: ExtensionTreeEvent[] = [];
  let viewId = '';
  if (typeof input.viewId === 'string' && input.viewId.trim() !== '') {
    viewId = input.viewId;
  } else {
    refusals.push({ code: 'invalid-view-id', detail: 'viewId must be a non-empty string' });
  }
  const { options, refusals: optionRefusals } = normalizeTreeViewOptions(input.options);
  refusals.push(...optionRefusals);
  let { roots, refusals: nodeRefusals } = normalizeTreeItems(
    Array.isArray(input.nodes) ? input.nodes : [],
  );
  refusals.push(...nodeRefusals);
  if (!Array.isArray(input.nodes)) {
    refusals.push({ code: 'invalid-payload', detail: 'nodes must be an array' });
  }

  let items = flatten(roots);
  let byId = new Map(items.map((item) => [item.id, item]));
  const expanded = new Set(items.filter((i) => i.collapsibleState === 'expanded').map((i) => i.id));
  const selected = new Set<string>();
  const checked = new Set(items.filter((i) => i.checkboxState === 'checked').map((i) => i.id));
  let focusedId: string | null = null;
  let visible = true;

  const visibleItems = (): ExtensionTreeItem[] => {
    const out: ExtensionTreeItem[] = [];
    const walk = (list: ExtensionTreeItem[]): void => {
      for (const item of list) {
        out.push(item);
        if (expanded.has(item.id)) walk(item.children);
      }
    };
    walk(roots);
    return out;
  };
  const isVisible = (id: string): boolean => visibleItems().some((i) => i.id === id);
  const ancestorsOf = (item: ExtensionTreeItem): ExtensionTreeItem[] => {
    const chain: ExtensionTreeItem[] = [];
    let parentId = item.parentId;
    while (parentId !== null) {
      const parent = byId.get(parentId);
      if (!parent) break;
      chain.push(parent);
      parentId = parent.parentId;
    }
    return chain;
  };
  const refuse = (code: ExtensionTreeRefusalCode, detail: string, id?: string): void => {
    refusals.push(id === undefined ? { code, detail } : { code, detail, id });
  };
  const setExpanded = (item: ExtensionTreeItem, expand: boolean): boolean => {
    if (item.collapsibleState === 'none') {
      refuse('not-collapsible', `item "${item.label}" is not collapsible`, item.id);
      return false;
    }
    if (expand === expanded.has(item.id)) return true;
    if (expand) {
      expanded.add(item.id);
      events.push({ type: 'expanded', id: item.id });
    } else {
      expanded.delete(item.id);
      events.push({ type: 'collapsed', id: item.id });
    }
    return true;
  };
  const applySelection = (ids: string[]): void => {
    const before = [...selected].join('\0');
    selected.clear();
    for (const id of ids) selected.add(id);
    const ordered = items.filter((i) => selected.has(i.id)).map((i) => i.id);
    if (ordered.join('\0') !== before) {
      events.push({ type: 'selectionChanged', ids: ordered });
    }
  };

  for (const operation of input.operations ?? []) {
    switch (operation.type) {
      case 'expand':
      case 'collapse':
      case 'toggle': {
        const item = byId.get(operation.id);
        if (!item) refuse('unknown-item', `no tree item "${operation.id}"`, operation.id);
        else
          setExpanded(
            item,
            operation.type === 'expand' || (operation.type === 'toggle' && !expanded.has(item.id)),
          );
        break;
      }
      case 'expandAll':
        for (const item of items) {
          if (item.collapsibleState !== 'none' && !expanded.has(item.id)) {
            expanded.add(item.id);
            events.push({ type: 'expanded', id: item.id });
          }
        }
        break;
      case 'collapseAll':
        if (!options.showCollapseAll) {
          refuse('collapse-all-not-shown', 'collapseAll requires showCollapseAll');
          break;
        }
        for (const item of items) {
          if (expanded.delete(item.id)) events.push({ type: 'collapsed', id: item.id });
        }
        break;
      case 'select': {
        const known: string[] = [];
        for (const id of operation.ids) {
          if (byId.has(id)) {
            if (!known.includes(id)) known.push(id);
          } else refuse('unknown-item', `no tree item "${id}"`, id);
        }
        if (!options.canSelectMany && known.length > 1) {
          refuse(
            'multi-select-not-allowed',
            'selecting more than one item requires canSelectMany; first kept',
          );
          applySelection(known.slice(0, 1));
        } else applySelection(known);
        break;
      }
      case 'toggleSelect': {
        const item = byId.get(operation.id);
        if (!item) refuse('unknown-item', `no tree item "${operation.id}"`, operation.id);
        else if (selected.has(item.id)) {
          applySelection([...selected].filter((id) => id !== item.id));
        } else if (options.canSelectMany) applySelection([...selected, item.id]);
        else applySelection([item.id]);
        break;
      }
      case 'setCheckbox': {
        const item = byId.get(operation.id);
        if (!item) {
          refuse('unknown-item', `no tree item "${operation.id}"`, operation.id);
          break;
        }
        if (item.checkboxState === undefined) {
          refuse('no-checkbox', `item "${item.label}" has no checkbox`, item.id);
          break;
        }
        const changed: string[] = [];
        const apply = (target: ExtensionTreeItem, value: boolean): void => {
          if (target.checkboxState === undefined) return;
          if (value !== checked.has(target.id)) {
            if (value) checked.add(target.id);
            else checked.delete(target.id);
            changed.push(target.id);
          }
        };
        apply(item, operation.checked);
        if (!options.manageCheckboxStateManually) {
          for (const descendant of flatten(item.children)) apply(descendant, operation.checked);
          for (const ancestor of ancestorsOf(item)) {
            const checkboxChildren = ancestor.children.filter((c) => c.checkboxState !== undefined);
            if (checkboxChildren.length > 0) {
              apply(
                ancestor,
                checkboxChildren.every((c) => checked.has(c.id)),
              );
            }
          }
        }
        if (changed.length > 0) {
          events.push({
            type: 'checkboxChanged',
            ids: items.filter((i) => changed.includes(i.id)).map((i) => i.id),
          });
        }
        break;
      }
      case 'reveal': {
        const item = byId.get(operation.id);
        if (!item) {
          refuse('unknown-item', `no tree item "${operation.id}"`, operation.id);
          break;
        }
        const ancestors = ancestorsOf(item);
        const expand = operation.expand ?? true;
        const toExpand =
          expand === true
            ? ancestors
            : expand === false
              ? []
              : ancestors.slice(0, Math.max(0, Math.floor(expand)));
        for (const ancestor of [...toExpand].reverse()) setExpanded(ancestor, true);
        if (!isVisible(item.id)) {
          refuse(
            'reveal-still-hidden',
            `item "${item.label}" is still under a collapsed ancestor`,
            item.id,
          );
          break;
        }
        if (operation.select ?? true) {
          applySelection(options.canSelectMany ? [...selected, item.id] : [item.id]);
        }
        if (operation.focus) {
          focusedId = item.id;
          events.push({ type: 'focused', id: item.id });
        }
        break;
      }
      case 'activate': {
        const item = byId.get(operation.id);
        if (!item) refuse('unknown-item', `no tree item "${operation.id}"`, operation.id);
        else if (!isVisible(item.id)) {
          refuse('item-not-visible', `item "${item.label}" is not visible`, item.id);
        } else {
          focusedId = item.id;
          applySelection([item.id]);
          events.push({ type: 'activated', id: item.id, commandId: item.command?.id });
        }
        break;
      }
      case 'moveFocus': {
        if (!Number.isInteger(operation.delta) || operation.delta === 0) {
          refuse('invalid-move', 'moveFocus delta must be a non-zero integer');
          break;
        }
        const rowsNow = visibleItems();
        if (rowsNow.length === 0) break;
        const current = rowsNow.findIndex((i) => i.id === focusedId);
        const next =
          current === -1
            ? operation.delta > 0
              ? 0
              : rowsNow.length - 1
            : Math.min(rowsNow.length - 1, Math.max(0, current + operation.delta));
        const target = rowsNow[next];
        if (target && target.id !== focusedId) {
          focusedId = target.id;
          events.push({ type: 'focused', id: target.id });
        }
        break;
      }
      case 'focusFirst':
      case 'focusLast': {
        const rowsNow = visibleItems();
        const target = operation.type === 'focusFirst' ? rowsNow[0] : rowsNow[rowsNow.length - 1];
        if (target && target.id !== focusedId) {
          focusedId = target.id;
          events.push({ type: 'focused', id: target.id });
        }
        break;
      }
      case 'setTitle':
        options.title = operation.title;
        break;
      case 'setDescription':
        options.description = operation.description;
        break;
      case 'setMessage':
        options.message = operation.message;
        break;
      case 'setBadge': {
        if (operation.badge === null || operation.badge === undefined) {
          options.badge = undefined;
          break;
        }
        const badge = parseBadge(operation.badge);
        if (badge.invalid) refuse('invalid-badge', 'badge value must be a non-negative integer');
        else options.badge = badge.badge;
        break;
      }
      case 'setVisible':
        if (operation.visible !== visible) {
          visible = operation.visible;
          events.push({ type: 'visibilityChanged', visible });
        }
        break;
      case 'refresh': {
        const beforeIds = items.map((i) => i.id);
        const refreshed = normalizeTreeItems(Array.isArray(operation.nodes) ? operation.nodes : []);
        refusals.push(...refreshed.refusals);
        roots = refreshed.roots;
        items = flatten(roots);
        byId = new Map(items.map((i) => [i.id, i]));
        const keptIds = beforeIds.filter((id) => byId.has(id));
        const droppedIds = beforeIds.filter((id) => !byId.has(id));
        for (const id of droppedIds) {
          expanded.delete(id);
          selected.delete(id);
          checked.delete(id);
          if (focusedId === id) focusedId = null;
        }
        for (const item of items) {
          if (!beforeIds.includes(item.id) && item.collapsibleState === 'expanded') {
            expanded.add(item.id);
          }
          if (!beforeIds.includes(item.id) && item.checkboxState === 'checked') {
            checked.add(item.id);
          }
        }
        events.push({ type: 'refreshed', keptIds, droppedIds });
        break;
      }
      default:
        refuse('invalid-operation', 'unknown tree view operation');
    }
  }

  const rows: ExtensionTreeRow[] = visibleItems().map((item) => ({
    id: item.id,
    label: item.label,
    highlights: item.highlights,
    description: item.description,
    tooltip: item.tooltip,
    icon: item.icon,
    contextValue: item.contextValue,
    resourceUri: item.resourceUri,
    accessibilityLabel: item.accessibilityLabel,
    depth: item.depth,
    parentId: item.parentId,
    hasChildren: item.children.length > 0 || item.lazyChildren,
    lazyChildren: item.lazyChildren,
    expanded: expanded.has(item.id),
    selected: selected.has(item.id),
    focused: focusedId === item.id,
    checkboxState:
      item.checkboxState === undefined ? undefined : checked.has(item.id) ? 'checked' : 'unchecked',
    command: item.command,
  }));

  return {
    viewId,
    options,
    visible,
    rows,
    itemIds: items.map((i) => i.id),
    expandedIds: items.filter((i) => expanded.has(i.id)).map((i) => i.id),
    selectionIds: items.filter((i) => selected.has(i.id)).map((i) => i.id),
    checkedIds: items.filter((i) => checked.has(i.id)).map((i) => i.id),
    focusedId,
    events,
    refusals,
    counts: {
      total: items.length,
      roots: roots.length,
      visibleRows: rows.length,
      expanded: expanded.size,
      selected: selected.size,
      checked: checked.size,
      maxDepth: items.reduce((max, i) => Math.max(max, i.depth), -1) + 1,
    },
  };
}
