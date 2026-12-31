import type { ToolbarAction } from '@/lib/toolbar';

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

interface ProviderEntry {
  types: Set<string>;
  provider: ContextActionProvider;
}

export const providers = new Map<string, ProviderEntry>();
export { ctxAttrs } from './ctx-attrs';
export { useContextActions } from './use-context-actions';
