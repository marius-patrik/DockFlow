import { Button } from '@dockflow/lib/components/ui/button';
import { layoutNodeId } from '@dockflow/lib/declarative-layout/layout-node-id';
import { layoutNodeStyle } from '@dockflow/lib/declarative-layout/layout-node-style';
import {
  type LayoutBindingSources,
  resolveLayoutProps,
} from '@dockflow/lib/declarative-layout/resolve-layout-props';
import type { LayoutElementNode, LayoutNode } from '@dockflow/lib/declarative-layout/types';
import { whenClauseMatches } from '@dockflow/lib/keybinding-when/evaluate-when-clause';
import type { CSSProperties, ReactNode } from 'react';

/**
 * Declarative layout renderer: composition is data, this is the
 * one recursive view over it. Containers become flex/grid/overlay
 * boxes, splits become flex panes honouring each pane's size spec,
 * elements render through the caller's registry callback (shell
 * chrome, `panel:<id>`, areas), and the window-area node renders
 * the caller's Dockview surface unchanged inside. `when` clauses
 * use the keybinding when-language; `$setting:`/`$context:` prop
 * bindings resolve against live sources. Unknown elements render
 * a labelled placeholder in edit mode and nothing in normal mode.
 * Every visual value comes from the document — gap, align, size,
 * element style — so the tree stays fully configurable.
 * Contract: .agents/requirements/declarative-layout.md
 */
export interface LayoutNodeViewProps {
  node: LayoutNode;
  /** Tree path for stable derived ids; root callers pass `$.root`. */
  path?: string | undefined;
  renderElement: (node: LayoutElementNode, props: Record<string, unknown>) => ReactNode;
  renderWindowArea?: (() => ReactNode) | undefined;
  /** Known element ids; unknown ones placeholder in edit mode. */
  knownElements?: ReadonlySet<string> | undefined;
  editMode?: boolean | undefined;
  selectedId?: string | undefined;
  onSelectNode?: ((id: string) => void) | undefined;
  bindings?: LayoutBindingSources | undefined;
}

export function LayoutNodeView(props: LayoutNodeViewProps) {
  const { node, renderElement, renderWindowArea, knownElements, editMode } = props;
  const path = props.path ?? '$.root';
  const id = layoutNodeId(node, path);
  const context = (props.bindings?.context ?? {}) as Record<
    string,
    string | number | boolean | string[] | undefined
  >;
  if (!whenClauseMatches(node.when, context) && !editMode) return null;

  const selected = props.selectedId === id;
  const editChrome = editMode ? (
    <Button
      variant="plain"
      size="none"
      type="button"
      aria-label={`Select layout node ${id}`}
      aria-pressed={selected}
      data-layout-node-select={id}
      className={`absolute top-0 start-0 z-30 rounded-ee-md px-1 py-px text-micro font-medium whitespace-nowrap ${
        selected
          ? 'bg-primary text-primary-foreground'
          : 'bg-muted text-muted-foreground hover:text-foreground'
      }`}
      onClick={(event) => {
        event.stopPropagation();
        props.onSelectNode?.(id);
      }}
    >
      {id}
    </Button>
  ) : null;
  const frame = (children: ReactNode, extraStyle?: CSSProperties) => (
    <div
      data-layout-node={id}
      data-highlight-active={(editMode && selected) || undefined}
      className={`relative min-w-0 min-h-0 ${
        editMode
          ? `rounded-md outline-1 outline-dashed outline-offset-1 ${
              selected ? 'outline-primary' : 'outline-muted-foreground/40'
            }`
          : ''
      }`}
      style={{ ...(layoutNodeStyle(node) as CSSProperties), ...extraStyle }}
    >
      {editChrome}
      {children}
    </div>
  );
  const child = (childNode: LayoutNode, childPath: string) => (
    <LayoutNodeView
      key={layoutNodeId(childNode, childPath)}
      {...props}
      node={childNode}
      path={childPath}
    />
  );

  if ('element' in node) {
    const known = !knownElements || knownElements.has(node.element);
    if (!known && !editMode) return null;
    return frame(
      known ? (
        renderElement(node, resolveLayoutProps(node.props, props.bindings ?? {}))
      ) : (
        <span
          data-layout-unknown-element={node.element}
          className="block truncate px-1.5 py-1 text-caption text-muted-foreground italic"
        >
          {node.element}
        </span>
      ),
    );
  }
  if ('windowArea' in node) {
    return frame(renderWindowArea ? renderWindowArea() : null, { flexGrow: 1 });
  }
  if ('split' in node) {
    return frame(
      node.panes.map((pane, i) => {
        const panePath = `${path}.panes[${i}].node`;
        const paneNode: LayoutNode = pane.size
          ? { ...pane.node, size: { ...pane.node.size, ...pane.size } }
          : pane.node;
        return (
          <div
            key={layoutNodeId(pane.node, panePath)}
            data-layout-pane={layoutNodeId(pane.node, panePath)}
            data-layout-pane-collapsible={pane.collapsible || undefined}
            className="relative flex min-w-0 min-h-0 flex-col"
            style={layoutNodeStyle(paneNode) as CSSProperties}
          >
            {child(paneNode, panePath)}
          </div>
        );
      }),
    );
  }
  const stacked = node.container === 'stack' || node.container === 'overlay';
  return frame(
    node.children.map((childNode, i) => {
      const rendered = child(childNode, `${path}.children[${i}]`);
      return stacked ? (
        <div
          key={layoutNodeId(childNode, `${path}.children[${i}]`)}
          className="relative min-w-0 min-h-0"
          style={{ gridArea: 'layout-stack' }}
        >
          {rendered}
        </div>
      ) : (
        rendered
      );
    }),
  );
}
