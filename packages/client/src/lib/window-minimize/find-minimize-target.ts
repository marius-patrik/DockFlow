import type { MinimizeRect } from './minimize-keyframes';

/**
 * Rect of the panel's button on a pinned surface (floating dock,
 * activity bars, sidebar pinned list) — the icon a window minimises
 * into. Tabs also carry `data-ctx-panel-id`, so the search is scoped
 * to pinned surfaces. Null when the panel has no visible button.
 */
export function findMinimizeTarget(panelId: string): MinimizeRect | null {
  const selector =
    `[data-pinned-surface] [data-ctx-panel-id="${CSS.escape(panelId)}"], ` +
    `[data-shell-element="pinned-list"] [data-ctx-panel-id="${CSS.escape(panelId)}"]`;
  const button = document.querySelector<HTMLElement>(selector);
  if (!button) return null;
  const rect = button.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
}
