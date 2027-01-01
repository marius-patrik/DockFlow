import type { LayoutNode } from './types';

/** Region containers that are shell surfaces, not generic boxes. */
export const SHELL_REGION_CONTAINER_IDS = new Set(['titlebar', 'statusbar', 'sidebar']);

/**
 * Ordered surface tokens of a declarative tree: which shell
 * surfaces exist, in walk order, under which parent. Region
 * containers are surfaces (their element children render through
 * the shell-layout config); secondary areas and the floating
 * omnibar/dock are markers for surfaces owned elsewhere (Dockview
 * edge groups, fixed hosts). Two trees with equal tokens place
 * every surface identically — the auto-mode parity check.
 * Contract: .agents/requirements/declarative-layout.md
 */
export function shellSurfaceTokens(root: LayoutNode): string[] {
  const tokens: string[] = [];
  const walk = (node: LayoutNode, parent: string) => {
    const id = node.id ?? parent;
    if ('container' in node) {
      if (SHELL_REGION_CONTAINER_IDS.has(id)) {
        tokens.push(`${id}@${parent}`);
        return;
      }
      for (const child of node.children) walk(child, id);
      return;
    }
    if ('split' in node) {
      for (const pane of node.panes) walk(pane.node, id);
      return;
    }
    if ('windowArea' in node) {
      tokens.push(`window@${parent}`);
      return;
    }
    if (node.element === 'pinned-list') {
      const placement = node.props?.placement;
      tokens.push(`pinned:${typeof placement === 'string' ? placement : id}@${parent}`);
    } else if (
      node.element === 'secondary-sidebar-area' ||
      node.element === 'secondary-panel-area'
    ) {
      tokens.push(`${node.element}@${parent}`);
    } else if (
      node.element === 'omnibar' &&
      (node.props?.floating === true || id === 'omnibar-floating')
    ) {
      tokens.push(`omnibar-floating@${parent}`);
    }
  };
  walk(root, 'root');
  return tokens;
}
