import { useEffect, useId, useRef } from 'react';
import type { ToolbarAction } from '@/lib/toolbar';

/**
 * Target-aware context menu hooks.
 *
 * Right-click actions depend on WHAT was clicked, not just the active
 * panel. Any element can declare itself a context target:
 *
 *   <button {...ctxAttrs('file', { path: entry.path, name: entry.name })}>
 *
 * which renders `data-ctx-type="file" data-ctx-path="…" …`. The component
 * that owns the state registers the actions for that target type:
 *
 *   useContextActions(['file', 'folder'], (target) => [ …actions… ]);
 *
 * Providers receive the resolved target (type + payload + element) and
 * return actions, or null to decline (e.g. another instance owns it).
 * The global menu renders the target's actions top-level, then the usual
 * grouped submenus. Built-in target types (tab, link, image, editor,
 * terminal, chrome, empty) are resolved from the DOM even without attrs.
 */

export type ContextTargetType =
  | 'file'
  | 'folder'
  | 'tab'
  | 'editor'
  | 'input'
  | 'terminal'
  | 'db-cell'
  | 'db-row'
  | 'db-table'
  | 'agent-message'
  | 'agent-conversation'
  | 'link'
  | 'image'
  | 'browser-page'
  | 'keychain-item'
  | 'diagram-node'
  | 'diagram-edge'
  | 'sidebar-panel'
  | 'git-change'
  | 'github-repo'
  | 'search-result'
  | 'chrome'
  | 'empty'
  | (string & {});

export interface ContextTarget {
  type: ContextTargetType;
  /** Human label for the menu header (file name, tab title, …). */
  label?: string | undefined;
  /** Dockview panel id this target belongs to, when known. Resolved
   * from the click's DOM ancestry (panel content wrapper or tab), never
   * from whichever panel happens to be active: right-clicking shell
   * chrome, the sidebar or a dialog must not inherit the active
   * panel's actions. */
  panelId?: string | undefined;
  /** True only when the click landed inside that panel's content (or
   * its tab). Panel contribution menus (export, panel tools) render
   * only then; a pinned-app icon or sidebar row naming a panel gets
   * that target's own actions, not the panel's full menu. */
  inPanelContent?: boolean | undefined;
  payload: Record<string, string>;
  element: HTMLElement | null;
  /**
   * Shell element this click landed inside, if any (titlebar / status
   * bar / sidebar instance, or a pinned-apps surface). Drives the
   * Configure… / Remove element context actions on every shell element,
   * whatever inner target (file, input, …) was clicked.
   */
  shellElement?:
    | { elementId: string; instanceId?: string | undefined; region?: string | undefined }
    | undefined;
}

export type ContextActionProvider = (target: ContextTarget) => ToolbarAction[] | null;

/** Coarse right-click context the global menu shapes itself around. */
export type MenuContext = 'generic' | 'tab' | 'editor' | 'input' | 'chrome';

/**
 * Classify a right-click target; null defers to a specific menu that
 * does not declare a ctx target.
 */
export function detectMenuContext(target: HTMLElement): MenuContext | null {
  if (target.closest('[data-slot="context-menu-trigger"]') && !target.closest('[data-ctx-type]'))
    return null;
  if (target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]'))
    return 'input';
  if (target.closest('.monaco-editor')) return 'editor';
  if (target.closest('.dv-tab, .dv-default-tab, .dv-tabs-and-actions-container')) return 'tab';
  if (target.closest('[data-context="editor"]')) return 'editor';
  if (target.closest('[data-shell-region]')) return 'chrome';
  return 'generic';
}

/**
 * Data attributes declaring an element a context target. Payload keys
 * are kebab-cased (`libId` → `data-ctx-lib-id`, read back as payload
 * key `lib-id`): React requires lowercase `data-*` attribute names and
 * warns on camelCase ones.
 */
export function ctxAttrs(
  type: ContextTargetType,
  payload: Record<string, string | undefined> = {},
): Record<string, string> {
  const attrs: Record<string, string> = { 'data-ctx-type': type };
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) continue;
    const name = key
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase();
    attrs[`data-ctx-${name}`] = value;
  }
  return attrs;
}

function payloadOf(element: HTMLElement): Record<string, string> {
  const payload: Record<string, string> = {};
  for (const attr of element.attributes) {
    if (attr.name.startsWith('data-ctx-') && attr.name !== 'data-ctx-type') {
      payload[attr.name.slice('data-ctx-'.length)] = attr.value;
    }
  }
  return payload;
}

/**
 * Resolve the right-click target from the DOM: nearest declared
 * `data-ctx-type` ancestor wins; otherwise built-in detection
 * (tab → link/image → db cell → terminal → editor → input → chrome).
 */
export function resolveContextTarget(target: HTMLElement | null): ContextTarget {
  if (!target) return { type: 'empty', payload: {}, element: null };
  const shellHost = target.closest<HTMLElement>('[data-shell-element]');
  const shellElement = shellHost?.dataset.shellElement
    ? {
        elementId: shellHost.dataset.shellElement,
        instanceId: shellHost.dataset.shellInstance || undefined,
        region: shellHost.dataset.shellRegion || undefined,
      }
    : undefined;
  const resolved = resolveInnerContextTarget(target);
  const scoped = withPanelScope(target, resolved);
  return shellElement ? { ...scoped, shellElement } : scoped;
}

/** Stamp panel scope from DOM ancestry. Panel content wrappers carry
 * data-panel-id (panel-registry); tabs resolve their own panelId.
 * Shell regions (sidebar/titlebar/statusbar) are never panel content,
 * even when they display the active panel's sections. */
function withPanelScope(target: HTMLElement, resolved: ContextTarget): ContextTarget {
  if (resolved.type === 'tab') return { ...resolved, inPanelContent: true };
  const panelHost = target.closest<HTMLElement>('[data-panel-id]');
  const inShell = Boolean(target.closest('[data-shell-region]'));
  if (panelHost?.dataset.panelId && !inShell) {
    return {
      ...resolved,
      panelId: panelHost.dataset.panelId,
      inPanelContent: true,
    };
  }
  return { ...resolved, inPanelContent: false };
}

function resolveInnerContextTarget(target: HTMLElement): ContextTarget {
  const declared = target.closest<HTMLElement>('[data-ctx-type]');
  if (declared) {
    const payload = payloadOf(declared);
    return {
      type: declared.dataset.ctxType ?? 'empty',
      label: payload.label ?? payload.name ?? payload.title,
      panelId: payload['panel-id'],
      payload,
      element: declared,
    };
  }

  const tab = target.closest<HTMLElement>('.dv-tab, .dv-default-tab');
  if (tab) {
    const inner = tab.querySelector<HTMLElement>('[data-ctx-panel-id]');
    const panelId = inner?.dataset.ctxPanelId;
    return {
      type: 'tab',
      label: inner?.dataset.ctxLabel ?? tab.textContent?.trim() ?? undefined,
      panelId,
      payload: panelId ? { 'panel-id': panelId } : {},
      element: tab,
    };
  }
  if (target.closest('.dv-tabs-and-actions-container')) {
    return { type: 'empty', label: 'Tab bar', payload: {}, element: target };
  }

  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (link) {
    return {
      type: 'link',
      label: link.textContent?.trim() || link.href,
      payload: { href: link.href },
      element: link,
    };
  }
  const image = target.closest<HTMLImageElement>('img[src]');
  if (image) {
    return {
      type: 'image',
      label: image.alt || 'Image',
      payload: { src: image.src, alt: image.alt },
      element: image,
    };
  }

  const cell = target.closest<HTMLElement>('[data-db-cell-value]');
  if (cell) {
    return {
      type: 'db-cell',
      label: cell.dataset.dbCellColumn,
      panelId: 'data',
      payload: {
        value: cell.dataset.dbCellValue ?? '',
        column: cell.dataset.dbCellColumn ?? '',
        row: cell.dataset.dbCellRow ?? '',
      },
      element: cell,
    };
  }

  if (target.closest('.xterm')) {
    return {
      type: 'terminal',
      label: 'Terminal',
      panelId: target.closest<HTMLElement>('[data-panel-id]')?.dataset.panelId ?? 'terminal',
      payload: {},
      element: target,
    };
  }
  if (target.closest('.monaco-editor, [data-context="editor"]')) {
    return { type: 'editor', payload: {}, element: target };
  }
  if (target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]')) {
    return { type: 'input', payload: {}, element: target };
  }

  // Diagram canvas: React Flow stamps data-id on node/edge wrappers.
  const node = target.closest<HTMLElement>('.react-flow__node[data-id]');
  if (node) {
    return {
      type: 'diagram-node',
      payload: { id: node.dataset.id ?? '' },
      element: node,
    };
  }
  const edge = target.closest<HTMLElement>('.react-flow__edge[data-id]');
  if (edge) {
    return {
      type: 'diagram-edge',
      payload: { id: edge.dataset.id ?? '' },
      element: edge,
    };
  }

  const chrome = target.closest<HTMLElement>('[data-shell-region]');
  if (chrome) {
    return {
      type: 'chrome',
      label: chrome.dataset.shellRegion,
      payload: { region: chrome.dataset.shellRegion ?? '' },
      element: chrome,
    };
  }

  return { type: 'empty', payload: {}, element: target };
}

// --- Provider registry ---------------------------------------------------

interface ProviderEntry {
  types: Set<string>;
  provider: ContextActionProvider;
}

const providers = new Map<string, ProviderEntry>();

/**
 * Register context actions for target types. The provider closure is
 * refreshed every render, so actions never capture stale state; the
 * registration is cleaned up on unmount. Return null to decline a
 * target (another mounted instance may own it).
 */
export function useContextActions(types: ContextTargetType[], provider: ContextActionProvider) {
  const instanceKey = useId();
  const latest = useRef(provider);
  latest.current = provider;
  const typesKey = types.join(',');
  useEffect(() => {
    providers.set(instanceKey, {
      types: new Set(typesKey.split(',')),
      provider: (target) => latest.current(target),
    });
    return () => {
      providers.delete(instanceKey);
    };
  }, [instanceKey, typesKey]);
}

/** Actions from every registered provider for this target, merged. */
export function resolveContextActions(target: ContextTarget): ToolbarAction[] {
  const actions: ToolbarAction[] = [];
  const seen = new Set<string>();
  for (const entry of providers.values()) {
    if (!entry.types.has(target.type)) continue;
    const provided = entry.provider(target);
    if (!provided) continue;
    for (const action of provided) {
      if (seen.has(action.id)) continue;
      seen.add(action.id);
      actions.push(action);
    }
  }
  return actions;
}
