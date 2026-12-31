import type { MenuContext } from './context-target';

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
