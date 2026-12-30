/**
 * VS Code extension Quick Pick (parity §1/§14, PLAN row 49).
 *
 * Pure engine for `window.showQuickPick(items, options)` /
 * `window.createQuickPick()`: raw item/option normalisation
 * (fail-closed by name), filter matching over label and optionally
 * description/detail with highlight ranges and match scoring,
 * separator group headers, `canPickMany` checked state, active-item
 * navigation, and accept/hide outcomes. Nothing is rendered and no
 * extension is dispatched to; wiring this into the live centred
 * overlay (and resolving the extension's promise) remains.
 */

export type QuickPickItemKind = 'item' | 'separator';

export interface QuickPickItem {
  /** Stable key for operations; defaults to the label. */
  id: string;
  label: string;
  description?: string | undefined;
  detail?: string | undefined;
  kind: QuickPickItemKind;
  /** Checked state; only meaningful with `canPickMany`. */
  picked: boolean;
  /** Stays visible even when it does not match the filter query. */
  alwaysShow: boolean;
  /** Position in the contributed item list, for stable ordering. */
  index: number;
}

export interface QuickPickOptions {
  title?: string | undefined;
  placeHolder?: string | undefined;
  canPickMany: boolean;
  matchOnDescription: boolean;
  matchOnDetail: boolean;
  ignoreFocusOut: boolean;
  /**
   * Sort visible items by match score, then label. Sorting breaks
   * separator groups, so separators are dropped from the visible
   * list while it is on. Default false: contribution order is kept.
   */
  sortByLabel: boolean;
  /** Item to make active first, if it is visible and selectable. */
  activeId?: string | undefined;
}

export type QuickPickRefusalCode =
  | 'invalid-payload'
  | 'invalid-label'
  | 'invalid-id'
  | 'invalid-kind'
  | 'invalid-option'
  | 'duplicate-id'
  | 'picked-requires-can-pick-many'
  | 'separator-not-selectable'
  | 'unknown-item'
  | 'item-not-visible'
  | 'toggle-requires-can-pick-many'
  | 'invalid-query'
  | 'invalid-move'
  | 'no-active-item'
  | 'quick-pick-closed'
  | 'too-many-items';

export interface QuickPickRefusal {
  code: QuickPickRefusalCode;
  detail: string;
  id?: string | undefined;
}

export type QuickPickOperation =
  | { type: 'setQuery'; query: string }
  | { type: 'toggle'; id: string }
  | { type: 'toggleAll' }
  | { type: 'setActive'; id: string }
  | { type: 'moveActive'; delta: number }
  | { type: 'accept' }
  | { type: 'hide' };

export type QuickPickMatchField = 'label' | 'description' | 'detail' | 'alwaysShow' | 'separator';

export interface QuickPickVisibleItem {
  item: QuickPickItem;
  /** Higher matches better; 0 when there is no query. */
  score: number;
  matchedOn: QuickPickMatchField[];
  /** Half-open [start, end) highlight ranges per matched field. */
  highlights: {
    label: [number, number][];
    description: [number, number][];
    detail: [number, number][];
  };
  active: boolean;
}

export interface QuickPickSurface {
  options: QuickPickOptions;
  items: QuickPickItem[];
  visible: QuickPickVisibleItem[];
  query: string;
  activeId: string | null;
  /** Checked ids in contribution order (`canPickMany` only). */
  selectedIds: string[];
  state: 'open' | 'accepted' | 'cancelled';
  /**
   * What `showQuickPick` resolves with, as ids: the active id in
   * single mode, every checked id in `canPickMany` mode, and null
   * while open or after hide/cancel.
   */
  resultIds: string[] | null;
  refusals: QuickPickRefusal[];
  counts: { total: number; visible: number; selected: number; filteredOut: number };
}

export const MAX_QUICK_PICK_ITEMS = 10_000;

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

export function normalizeQuickPickItem(
  raw: unknown,
  index: number,
): { item: QuickPickItem } | { refusal: QuickPickRefusal } {
  // VS Code also accepts plain strings as items.
  if (typeof raw === 'string') raw = { label: raw };
  if (!isRecord(raw)) {
    return { refusal: { code: 'invalid-payload', detail: `item ${index} is not an object` } };
  }
  const label = raw['label'];
  if (typeof label !== 'string' || label.trim() === '') {
    return { refusal: { code: 'invalid-label', detail: `item ${index} has no usable label` } };
  }
  const idRaw = raw['id'];
  if (idRaw !== undefined && (typeof idRaw !== 'string' || idRaw.trim() === '')) {
    return {
      refusal: { code: 'invalid-id', detail: `item "${label}" has a non-string or empty id` },
    };
  }
  const kindRaw = raw['kind'];
  if (kindRaw !== undefined && kindRaw !== 'item' && kindRaw !== 'separator') {
    return {
      refusal: {
        code: 'invalid-kind',
        detail: `item "${label}" kind must be "item" or "separator"`,
        id: typeof idRaw === 'string' ? idRaw : label,
      },
    };
  }
  const description = optionalString(raw, 'description');
  const detail = optionalString(raw, 'detail');
  if (description.invalid || detail.invalid) {
    return {
      refusal: {
        code: 'invalid-payload',
        detail: `item "${label}" description/detail must be strings`,
        id: typeof idRaw === 'string' ? idRaw : label,
      },
    };
  }
  for (const key of ['picked', 'alwaysShow'] as const) {
    if (raw[key] !== undefined && typeof raw[key] !== 'boolean') {
      return {
        refusal: {
          code: 'invalid-payload',
          detail: `item "${label}" ${key} must be a boolean`,
          id: typeof idRaw === 'string' ? idRaw : label,
        },
      };
    }
  }
  return {
    item: {
      id: typeof idRaw === 'string' ? idRaw : label,
      label,
      description: description.value,
      detail: detail.value,
      kind: kindRaw === 'separator' ? 'separator' : 'item',
      picked: raw['picked'] === true,
      alwaysShow: raw['alwaysShow'] === true,
      index,
    },
  };
}

export function normalizeQuickPickOptions(raw: unknown): {
  options: QuickPickOptions;
  refusals: QuickPickRefusal[];
} {
  const options: QuickPickOptions = {
    canPickMany: false,
    matchOnDescription: false,
    matchOnDetail: false,
    ignoreFocusOut: false,
    sortByLabel: false,
  };
  const refusals: QuickPickRefusal[] = [];
  if (raw === undefined) return { options, refusals };
  if (!isRecord(raw)) {
    refusals.push({ code: 'invalid-option', detail: 'options is not an object' });
    return { options, refusals };
  }
  for (const key of ['title', 'placeHolder', 'activeId'] as const) {
    const value = raw[key];
    if (value === undefined) continue;
    if (typeof value !== 'string') {
      refusals.push({ code: 'invalid-option', detail: `option ${key} must be a string` });
      continue;
    }
    options[key] = value;
  }
  for (const key of [
    'canPickMany',
    'matchOnDescription',
    'matchOnDetail',
    'ignoreFocusOut',
    'sortByLabel',
  ] as const) {
    const value = raw[key];
    if (value === undefined) continue;
    if (typeof value !== 'boolean') {
      refusals.push({ code: 'invalid-option', detail: `option ${key} must be a boolean` });
      continue;
    }
    options[key] = value;
  }
  return { options, refusals };
}

interface FieldMatch {
  score: number;
  ranges: [number, number][];
}

/** Case-insensitive substring, else subsequence, match of query in text. */
function matchField(text: string, query: string): FieldMatch | null {
  const haystack = text.toLowerCase();
  const at = haystack.indexOf(query);
  if (at >= 0) {
    const prefixBonus = at === 0 ? 20 : 0;
    return { score: 80 + prefixBonus - Math.min(at, 20), ranges: [[at, at + query.length]] };
  }
  const ranges: [number, number][] = [];
  let cursor = 0;
  for (const char of query) {
    const found = haystack.indexOf(char, cursor);
    if (found < 0) return null;
    const last = ranges[ranges.length - 1];
    if (last && last[1] === found) last[1] = found + 1;
    else ranges.push([found, found + 1]);
    cursor = found + 1;
  }
  const span = (ranges[ranges.length - 1]?.[1] ?? 0) - (ranges[0]?.[0] ?? 0);
  return { score: Math.max(1, 50 - (span - query.length)), ranges };
}

function matchItem(
  item: QuickPickItem,
  query: string,
  options: QuickPickOptions,
): Omit<QuickPickVisibleItem, 'item' | 'active'> | null {
  const highlights: QuickPickVisibleItem['highlights'] = {
    label: [],
    description: [],
    detail: [],
  };
  if (query === '') return { score: 0, matchedOn: [], highlights };
  const matchedOn: QuickPickMatchField[] = [];
  let score = 0;
  const label = matchField(item.label, query);
  if (label) {
    matchedOn.push('label');
    highlights.label = label.ranges;
    score = Math.max(score, label.score);
  }
  if (options.matchOnDescription && item.description !== undefined) {
    const match = matchField(item.description, query);
    if (match) {
      matchedOn.push('description');
      highlights.description = match.ranges;
      score = Math.max(score, Math.min(match.score, 40));
    }
  }
  if (options.matchOnDetail && item.detail !== undefined) {
    const match = matchField(item.detail, query);
    if (match) {
      matchedOn.push('detail');
      highlights.detail = match.ranges;
      score = Math.max(score, Math.min(match.score, 30));
    }
  }
  if (matchedOn.length === 0) {
    if (!item.alwaysShow) return null;
    return { score: 0, matchedOn: ['alwaysShow'], highlights };
  }
  return { score, matchedOn, highlights };
}

function computeVisibleItems(
  items: QuickPickItem[],
  query: string,
  options: QuickPickOptions,
): QuickPickVisibleItem[] {
  const needle = query.trim().toLowerCase();
  const matched = new Map<string, Omit<QuickPickVisibleItem, 'item' | 'active'>>();
  for (const item of items) {
    if (item.kind === 'separator') continue;
    const match = matchItem(item, needle, options);
    if (match) matched.set(item.id, match);
  }
  const visible: QuickPickVisibleItem[] = [];
  if (options.sortByLabel) {
    const selectable = items.filter((item) => matched.has(item.id));
    selectable.sort((a, b) => {
      const byScore = (matched.get(b.id)?.score ?? 0) - (matched.get(a.id)?.score ?? 0);
      return byScore !== 0 ? byScore : a.label.localeCompare(b.label);
    });
    for (const item of selectable) {
      const match = matched.get(item.id);
      if (match) visible.push({ item, ...match, active: false });
    }
    return visible;
  }
  // A separator header shows only when a following item in its
  // group (up to the next separator) is visible.
  items.forEach((item, position) => {
    if (item.kind === 'separator') {
      let groupHasVisible = false;
      for (const next of items.slice(position + 1)) {
        if (next.kind === 'separator') break;
        if (matched.has(next.id)) {
          groupHasVisible = true;
          break;
        }
      }
      if (groupHasVisible) {
        visible.push({
          item,
          score: 0,
          matchedOn: ['separator'],
          highlights: { label: [], description: [], detail: [] },
          active: false,
        });
      }
      return;
    }
    const match = matched.get(item.id);
    if (match) visible.push({ item, ...match, active: false });
  });
  return visible;
}

export function planQuickPick(input: {
  items: unknown[];
  options?: unknown;
  query?: string | undefined;
  operations?: QuickPickOperation[] | undefined;
}): QuickPickSurface {
  const { options, refusals } = normalizeQuickPickOptions(input.options);
  const items: QuickPickItem[] = [];
  const seen = new Set<string>();
  const rawItems = Array.isArray(input.items) ? input.items : [];
  if (rawItems.length > MAX_QUICK_PICK_ITEMS) {
    refusals.push({
      code: 'too-many-items',
      detail: `${rawItems.length} items exceeds the ${MAX_QUICK_PICK_ITEMS} cap; excess dropped`,
    });
  }
  rawItems.slice(0, MAX_QUICK_PICK_ITEMS).forEach((raw, index) => {
    const result = normalizeQuickPickItem(raw, index);
    if ('refusal' in result) {
      refusals.push(result.refusal);
      return;
    }
    const item = result.item;
    if (seen.has(item.id)) {
      refusals.push({
        code: 'duplicate-id',
        detail: `duplicate quick pick id "${item.id}"; first kept`,
        id: item.id,
      });
      return;
    }
    seen.add(item.id);
    if (item.picked && item.kind === 'separator') {
      refusals.push({
        code: 'separator-not-selectable',
        detail: `separator "${item.label}" cannot be picked`,
        id: item.id,
      });
      item.picked = false;
    } else if (item.picked && !options.canPickMany) {
      refusals.push({
        code: 'picked-requires-can-pick-many',
        detail: `item "${item.label}" is picked but canPickMany is off`,
        id: item.id,
      });
      item.picked = false;
    }
    items.push(item);
  });

  let query = typeof input.query === 'string' ? input.query : '';
  let state: QuickPickSurface['state'] = 'open';
  let resultIds: string[] | null = null;
  let activeId: string | null = null;

  const computeVisible = (): QuickPickVisibleItem[] => computeVisibleItems(items, query, options);

  const firstSelectableId = (): string | null =>
    computeVisible().find((entry) => entry.item.kind === 'item')?.item.id ?? null;

  if (options.activeId !== undefined) {
    const target = items.find((item) => item.id === options.activeId);
    if (!target) {
      refusals.push({
        code: 'unknown-item',
        detail: `activeId "${options.activeId}" is not a contributed item`,
        id: options.activeId,
      });
    } else if (target.kind === 'separator') {
      refusals.push({
        code: 'separator-not-selectable',
        detail: `activeId "${options.activeId}" is a separator`,
        id: options.activeId,
      });
    } else if (!computeVisible().some((entry) => entry.item.id === target.id)) {
      refusals.push({
        code: 'item-not-visible',
        detail: `activeId "${options.activeId}" is filtered out by the initial query`,
        id: options.activeId,
      });
    } else {
      activeId = target.id;
    }
  }
  activeId ??= firstSelectableId();

  for (const operation of input.operations ?? []) {
    if (state !== 'open') {
      refusals.push({
        code: 'quick-pick-closed',
        detail: `operation ${operation.type} after the quick pick ${state}`,
      });
      continue;
    }
    switch (operation.type) {
      case 'setQuery': {
        if (typeof operation.query !== 'string') {
          refusals.push({ code: 'invalid-query', detail: 'query must be a string' });
          break;
        }
        query = operation.query;
        activeId = firstSelectableId();
        break;
      }
      case 'toggle': {
        const target = items.find((item) => item.id === operation.id);
        if (!target) {
          refusals.push({
            code: 'unknown-item',
            detail: `toggle target "${operation.id}" is not a contributed item`,
            id: operation.id,
          });
        } else if (target.kind === 'separator') {
          refusals.push({
            code: 'separator-not-selectable',
            detail: `separator "${target.label}" cannot be toggled`,
            id: target.id,
          });
        } else if (!options.canPickMany) {
          refusals.push({
            code: 'toggle-requires-can-pick-many',
            detail: `toggle of "${target.label}" needs canPickMany`,
            id: target.id,
          });
        } else {
          target.picked = !target.picked;
        }
        break;
      }
      case 'toggleAll': {
        if (!options.canPickMany) {
          refusals.push({
            code: 'toggle-requires-can-pick-many',
            detail: 'toggleAll needs canPickMany',
          });
          break;
        }
        const visibleSelectable = computeVisible()
          .map((entry) => entry.item)
          .filter((item) => item.kind === 'item');
        const allPicked =
          visibleSelectable.length > 0 && visibleSelectable.every((item) => item.picked);
        for (const item of visibleSelectable) item.picked = !allPicked;
        break;
      }
      case 'setActive': {
        const target = items.find((item) => item.id === operation.id);
        if (!target) {
          refusals.push({
            code: 'unknown-item',
            detail: `setActive target "${operation.id}" is not a contributed item`,
            id: operation.id,
          });
        } else if (target.kind === 'separator') {
          refusals.push({
            code: 'separator-not-selectable',
            detail: `separator "${target.label}" cannot become active`,
            id: target.id,
          });
        } else if (!computeVisible().some((entry) => entry.item.id === target.id)) {
          refusals.push({
            code: 'item-not-visible',
            detail: `item "${target.label}" is filtered out and cannot become active`,
            id: target.id,
          });
        } else {
          activeId = target.id;
        }
        break;
      }
      case 'moveActive': {
        if (!Number.isInteger(operation.delta) || operation.delta === 0) {
          refusals.push({
            code: 'invalid-move',
            detail: `moveActive delta must be a non-zero integer, got ${operation.delta}`,
          });
          break;
        }
        const selectable = computeVisible()
          .map((entry) => entry.item)
          .filter((item) => item.kind === 'item');
        if (selectable.length === 0) {
          refusals.push({ code: 'no-active-item', detail: 'no visible item to move to' });
          break;
        }
        const current = selectable.findIndex((item) => item.id === activeId);
        const next =
          current < 0
            ? operation.delta > 0
              ? 0
              : selectable.length - 1
            : (((current + operation.delta) % selectable.length) + selectable.length) %
              selectable.length;
        activeId = selectable[next]?.id ?? null;
        break;
      }
      case 'accept': {
        if (options.canPickMany) {
          resultIds = items.filter((item) => item.picked).map((item) => item.id);
          state = 'accepted';
        } else if (activeId === null) {
          refusals.push({
            code: 'no-active-item',
            detail: 'accept with no active item; quick pick stays open',
          });
        } else {
          resultIds = [activeId];
          state = 'accepted';
        }
        break;
      }
      case 'hide': {
        resultIds = null;
        state = 'cancelled';
        break;
      }
    }
  }

  const visible = computeVisible();
  for (const entry of visible) entry.active = entry.item.id === activeId;
  const selectedIds = items.filter((item) => item.picked).map((item) => item.id);
  const visibleSelectable = visible.filter((entry) => entry.item.kind === 'item').length;
  const totalSelectable = items.filter((item) => item.kind === 'item').length;
  return {
    options,
    items,
    visible,
    query,
    activeId,
    selectedIds,
    state,
    resultIds,
    refusals,
    counts: {
      total: items.length,
      visible: visible.length,
      selected: selectedIds.length,
      filteredOut: totalSelectable - visibleSelectable,
    },
  };
}
