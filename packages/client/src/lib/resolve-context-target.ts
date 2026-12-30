import type { ContextTarget } from './context-target';
import { payloadOf } from './context-target-payload-of';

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
