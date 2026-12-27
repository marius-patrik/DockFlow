/**
 * Menubar customization layer.
 *
 * The shell menubar element renders menus contributed by the shell and
 * the active panel (File/Edit/View/Selection/Go/Run/Terminal/Window/
 * Help + the panel-named menu). This config — stored in settings as
 * `general.menubar` (localStorage + Postgres per account) and shipped
 * in profile folders as part of `layout.json`, a stackable theme
 * layer — decides which menus appear, in which order, under which
 * label, and which of their items are shown, renamed or reordered.
 * No profile gets special-case menubar code; a profile that wants a
 * different menubar (e.g. VS Code's File/Edit/Selection/View/Go/Run/
 * Terminal/Help) ships different data.
 *
 * Visibility is the separate theme-managed setting
 * `general.menubarVisibility`: classic (always), toggle (hidden until
 * Alt is pressed, Alt again hides), hidden, compact (one hamburger
 * menu holding every menu as a submenu).
 *
 * Shape:
 * {
 *   "version": 1,
 *   "menus": [
 *     { "id": "file" },
 *     { "id": "edit", "label": "Edit", "hiddenItems": ["edit.find"] },
 *     { "id": "view", "items": ["view.toggle-sidebar", "view.panels"] },
 *     { "id": "window", "hidden": true }
 *   ]
 * }
 *
 * `items`, when present, is an allowlist in display order: only those
 * item ids render, in that order. Without it every contributed item
 * renders in contribution order minus `hiddenItems`. `labels` renames
 * items by id. The dynamic panel menu uses id "panel".
 */

export type MenubarVisibility = 'classic' | 'toggle' | 'hidden' | 'compact';

export const MENUBAR_VISIBILITIES: MenubarVisibility[] = ['classic', 'toggle', 'hidden', 'compact'];

export interface MenubarMenuConfig {
  id: string;
  label?: string;
  hidden?: boolean;
  /** Allowlist of item ids in display order; omitted = all items. */
  items?: string[];
  hiddenItems?: string[];
  labels?: Record<string, string>;
}

export interface MenubarConfig {
  version: 1;
  menus: MenubarMenuConfig[];
}

/** Stock Dockflow menubar: File/Edit/View/<panel>/Window/Help. */
export const DEFAULT_MENUBAR_CONFIG: MenubarConfig = {
  version: 1,
  menus: [
    { id: 'file' },
    { id: 'edit' },
    { id: 'view' },
    { id: 'panel' },
    { id: 'window' },
    { id: 'help' },
  ],
};

const MAX_MENUS = 24;
const MAX_ITEMS = 128;
const ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseIdList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ids: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string' || !ID_PATTERN.test(entry)) continue;
    if (!ids.includes(entry)) ids.push(entry);
    if (ids.length >= MAX_ITEMS) break;
  }
  return ids;
}

function parseLabels(raw: unknown): Record<string, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const labels: Record<string, string> = {};
  for (const [id, label] of Object.entries(raw)) {
    if (!ID_PATTERN.test(id) || typeof label !== 'string' || !label.trim()) continue;
    labels[id] = label.slice(0, 80);
    if (Object.keys(labels).length >= MAX_ITEMS) break;
  }
  return Object.keys(labels).length > 0 ? labels : undefined;
}

function parseMenu(raw: unknown): MenubarMenuConfig | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id)) return null;
  const menu: MenubarMenuConfig = { id: raw.id };
  if (typeof raw.label === 'string' && raw.label.trim()) menu.label = raw.label.slice(0, 80);
  if (raw.hidden === true) menu.hidden = true;
  const items = parseIdList(raw.items);
  if (items) menu.items = items;
  const hiddenItems = parseIdList(raw.hiddenItems);
  if (hiddenItems && hiddenItems.length > 0) menu.hiddenItems = hiddenItems;
  const labels = parseLabels(raw.labels);
  if (labels) menu.labels = labels;
  return menu;
}

/** Parse untrusted config; anything unusable falls back to the default. */
export function parseMenubarConfig(raw: unknown): MenubarConfig {
  if (!isRecord(raw) || !Array.isArray(raw.menus)) return DEFAULT_MENUBAR_CONFIG;
  const menus: MenubarMenuConfig[] = [];
  for (const entry of raw.menus) {
    const menu = parseMenu(entry);
    if (!menu || menus.some((existing) => existing.id === menu.id)) continue;
    menus.push(menu);
    if (menus.length >= MAX_MENUS) break;
  }
  return menus.length > 0 ? { version: 1, menus } : DEFAULT_MENUBAR_CONFIG;
}

/**
 * Stack merge: the overlay's menu order wins when it lists menus;
 * per-menu fields merge over the base entry with the same id, and
 * base menus the overlay does not mention keep their base position
 * after the overlay's. An overlay with no menus changes nothing.
 */
export function mergeMenubarConfigs(base: MenubarConfig, overlay: MenubarConfig): MenubarConfig {
  if (overlay.menus.length === 0) return base;
  const merged: MenubarMenuConfig[] = overlay.menus.map((menu) => {
    const under = base.menus.find((entry) => entry.id === menu.id);
    return under ? { ...under, ...menu } : menu;
  });
  for (const menu of base.menus) {
    if (!merged.some((entry) => entry.id === menu.id)) merged.push(menu);
  }
  return { version: 1, menus: merged.slice(0, MAX_MENUS) };
}

export interface AvailableMenu<Item> {
  id: string;
  label: string;
  items: Item[];
}

/**
 * Resolve config against the menus actually contributed right now:
 * config order, hidden menus dropped, unknown menu ids dropped,
 * item allowlist/hidden/rename applied. Menus left with no items
 * (e.g. the panel menu when the panel contributes none) drop out.
 */
export function resolveMenubarMenus<Item extends { id: string; label: string }>(
  config: MenubarConfig,
  available: AvailableMenu<Item>[],
): AvailableMenu<Item>[] {
  const resolved: AvailableMenu<Item>[] = [];
  for (const menuConfig of config.menus) {
    if (menuConfig.hidden) continue;
    const menu = available.find((entry) => entry.id === menuConfig.id);
    if (!menu) continue;
    let items = menu.items;
    if (menuConfig.items) {
      const order = menuConfig.items;
      items = order.flatMap((id) => {
        const item = menu.items.find((entry) => entry.id === id);
        return item ? [item] : [];
      });
    }
    if (menuConfig.hiddenItems) {
      const hidden = new Set(menuConfig.hiddenItems);
      items = items.filter((item) => !hidden.has(item.id));
    }
    if (menuConfig.labels) {
      const labels = menuConfig.labels;
      items = items.map((item) => (labels[item.id] ? { ...item, label: labels[item.id] } : item));
    }
    if (items.length === 0) continue;
    resolved.push({ id: menu.id, label: menuConfig.label ?? menu.label, items });
  }
  return resolved;
}

/** Whether the menubar renders at all for a visibility mode. */
export function menubarIsVisible(visibility: MenubarVisibility, altRevealed: boolean): boolean {
  switch (visibility) {
    case 'classic':
    case 'compact':
      return true;
    case 'toggle':
      return altRevealed;
    case 'hidden':
      return false;
  }
}

export function parseMenubarVisibility(raw: unknown): MenubarVisibility {
  return MENUBAR_VISIBILITIES.includes(raw as MenubarVisibility)
    ? (raw as MenubarVisibility)
    : 'classic';
}
