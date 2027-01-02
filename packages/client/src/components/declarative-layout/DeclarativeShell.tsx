import { type CSSProperties, Fragment, type ReactNode } from 'react';
import { layoutNodeId } from '@/lib/declarative-layout/layout-node-id';
import { layoutNodeStyle } from '@/lib/declarative-layout/layout-node-style';
import { panelIdFromElementId } from '@/lib/declarative-layout/panel-id-from-element-id';
import { resolveLayoutProps } from '@/lib/declarative-layout/resolve-layout-props';
import { SHELL_REGION_CONTAINER_IDS } from '@/lib/declarative-layout/shell-surface-tokens';
import type { LayoutDocument, LayoutElementNode, LayoutNode } from '@/lib/declarative-layout/types';
import { whenClauseMatches } from '@/lib/keybinding-when/evaluate-when-clause';
import { isFlexibleShellElement, SHELL_ELEMENT_MAP } from '@/lib/shell-layout';

/**
 * The shell rendered from the resolved declarative tree (PLAN 27,
 * migration slice 3): composition is data, surfaces are the same
 * components the legacy arrangement mounts — titlebar/statusbar/
 * sidebar region containers claim those surfaces (their element
 * children render through the shell-layout config inside them),
 * the window-area node claims the Dockview main surface, pinned
 * placements claim the pinned hosts, and any other element renders
 * through the caller's shell-element registry. Secondary areas,
 * notifications/dialog/coach-marks and the floating dock/omnibar
 * are markers: Dockview edge groups and the fixed hosts own those
 * surfaces, the tree records where they belong.
 *
 * Parity rules: surface frames are `display: contents` (the tree
 * adds no box around a surface), container/split gaps come from
 * the document (absent = 0; surfaces own their padding, one-owner
 * spacing), and each surface claims at most once — a duplicated
 * node renders nothing instead of doubling chrome. Zen
 * (`chromeHidden`) collapses every chrome node, leaving the
 * window area full-bleed exactly as the legacy arrangement does.
 * Contract: .agents/requirements/declarative-layout.md
 */
export interface DeclarativeShellSurfaces {
  titlebar: ReactNode;
  sidebar: ReactNode;
  statusbar: ReactNode;
  main: ReactNode;
  pinnedTop: ReactNode;
  pinned: ReactNode;
}

export interface DeclarativeShellProps {
  document: LayoutDocument;
  surfaces: DeclarativeShellSurfaces;
  chromeHidden?: boolean | undefined;
  context?: Record<string, string | number | boolean | string[] | undefined> | undefined;
  settings?: Record<string, unknown> | undefined;
  renderGenericElement?:
    | ((node: LayoutElementNode, props: Record<string, unknown>) => ReactNode)
    | undefined;
  /** Generic bar containers (#1897): a container whose id is a bar
   * instance (toolbar bar, activity bar, user-added bar) claims that
   * bar's surface — editable drop target included — instead of
   * rendering its element children generically a second time. */
  isShellBar?: ((id: string) => boolean) | undefined;
  renderShellBar?: ((id: string) => ReactNode) | undefined;
}

const MARKER_ELEMENTS = new Set([
  'secondary-sidebar-area',
  'secondary-panel-area',
  'notifications',
  'dialog-host',
  'coach-marks',
]);

function containsWindowArea(node: LayoutNode): boolean {
  if ('windowArea' in node) return true;
  if ('container' in node) return node.children.some(containsWindowArea);
  if ('split' in node) return node.panes.some((pane) => containsWindowArea(pane.node));
  return false;
}

export function DeclarativeShell(props: DeclarativeShellProps) {
  const claimed = new Set<string>();
  const claim = (key: string, surface: ReactNode): ReactNode => {
    if (claimed.has(key) || props.chromeHidden) return null;
    claimed.add(key);
    return (
      <div key={key} data-layout-surface={key} style={{ display: 'contents' }}>
        {surface}
      </div>
    );
  };

  const renderElement = (node: LayoutElementNode): ReactNode => {
    if (MARKER_ELEMENTS.has(node.element)) return null;
    if (node.element === 'pinned-list') {
      const placement = node.props?.placement;
      if (placement === 'activity-bar') return claim('sidebar', props.surfaces.sidebar);
      if (placement === 'activity-bar-top') return claim('pinned-top', props.surfaces.pinnedTop);
      if (placement === 'activity-bar-bottom') return claim('pinned', props.surfaces.pinned);
      // dock-floating / hidden / sidebar: fixed host or region owns it.
      return null;
    }
    if (node.element === 'omnibar' && node.props?.floating === true) return null;
    if (props.chromeHidden) return null;
    const panelId = panelIdFromElementId(node.element);
    if (panelId) {
      // Panels outside the window area are migration slice 5; the
      // node stays visible and labelled instead of silently absent.
      return (
        <div
          data-layout-panel-element={panelId}
          className="flex min-h-0 min-w-0 flex-1 items-center justify-center p-2 text-caption text-muted-foreground italic"
        >
          {panelId}
        </div>
      );
    }
    const rendered = props.renderGenericElement?.(
      node,
      resolveLayoutProps(node.props, { settings: props.settings, context: props.context }),
    );
    if (rendered === null || rendered === undefined) return null;
    // Same registry width-pressure contract as the region renderer
    // (#1854): a fixed-content shell element keeps its intrinsic
    // width in a declarative row too; only flexible absorbers shrink
    // below content. Non-shell elements keep document sizing as-is.
    const fixedShellElement =
      SHELL_ELEMENT_MAP.has(node.element) && !isFlexibleShellElement(node.element);
    return (
      <div
        data-layout-element={node.element}
        className="pointer-events-auto relative flex min-w-0 items-center"
        style={
          {
            ...layoutNodeStyle(node),
            ...(fixedShellElement ? { flexShrink: 0, minWidth: 'auto' } : {}),
          } as CSSProperties
        }
      >
        {rendered}
      </div>
    );
  };

  const renderNode = (node: LayoutNode, path: string): ReactNode => {
    if (!whenClauseMatches(node.when, props.context ?? {})) return null;
    const id = layoutNodeId(node, path);
    if ('element' in node) return renderElement(node);
    if ('windowArea' in node) {
      if (claimed.has('main')) return null;
      claimed.add('main');
      return (
        <div data-layout-surface="main" style={{ display: 'contents' }}>
          {props.surfaces.main}
        </div>
      );
    }
    if ('split' in node) {
      return (
        <div
          data-layout-node={id}
          className="relative flex min-h-0 min-w-0 flex-1"
          style={{
            flexDirection: node.split === 'horizontal' ? 'row' : 'column',
            gap: 0,
          }}
        >
          {node.panes.map((pane, index) => {
            const panePath = `${path}.panes[${index}].node`;
            const grow = containsWindowArea(pane.node);
            const basis =
              !grow && 'element' in pane.node && !MARKER_ELEMENTS.has(pane.node.element)
                ? (pane.size?.basis ?? pane.node.size?.basis)
                : undefined;
            return (
              <div
                key={layoutNodeId(pane.node, panePath)}
                data-layout-pane={layoutNodeId(pane.node, panePath)}
                className="relative flex min-h-0 min-w-0 flex-col"
                style={{
                  flexGrow: grow ? 1 : 0,
                  flexShrink: grow ? 1 : 0,
                  flexBasis: basis ?? 'auto',
                }}
              >
                {renderNode(pane.node, panePath)}
              </div>
            );
          })}
        </div>
      );
    }
    if (SHELL_REGION_CONTAINER_IDS.has(id)) {
      const surface =
        id === 'titlebar'
          ? props.surfaces.titlebar
          : id === 'statusbar'
            ? props.surfaces.statusbar
            : props.surfaces.sidebar;
      return claim(id, surface);
    }
    if (props.isShellBar?.(id)) {
      return claim(`bar:${id}`, props.renderShellBar?.(id) ?? null);
    }
    const stacked = node.container === 'stack' || node.container === 'overlay';
    const isRoot = path === '$.root';
    return (
      <div
        data-layout-node={id}
        className={`relative min-h-0 min-w-0 flex-1 ${isRoot ? 'w-full' : 'h-full'} ${
          node.container === 'overlay' ? 'pointer-events-none' : ''
        }`}
        style={{
          display: stacked ? 'grid' : 'flex',
          flexDirection:
            node.container === 'row' ? 'row' : node.container === 'column' ? 'column' : undefined,
          gridTemplateAreas: stacked ? '"layout-stack"' : undefined,
          gridTemplateRows: stacked ? 'minmax(0, 1fr)' : undefined,
          gridTemplateColumns: stacked ? 'minmax(0, 1fr)' : undefined,
          gap: node.gap ?? 0,
          alignItems:
            node.align === 'start' ? 'flex-start' : node.align === 'end' ? 'flex-end' : node.align,
        }}
      >
        {node.children.map((child, index) => {
          const childPath = `${path}.children[${index}]`;
          const rendered = renderNode(child, childPath);
          if (!stacked) return <Fragment key={layoutNodeId(child, childPath)}>{rendered}</Fragment>;
          return (
            <div
              key={layoutNodeId(child, childPath)}
              className={`relative min-h-0 min-w-0 ${
                node.container === 'overlay' ||
                ('container' in child && child.container === 'overlay')
                  ? 'pointer-events-none'
                  : ''
              }`}
              style={{ gridArea: 'layout-stack' }}
            >
              {rendered}
            </div>
          );
        })}
      </div>
    );
  };

  return <>{renderNode(props.document.root, '$.root')}</>;
}
