import type { LayoutNode } from '@dockflow/lib/declarative-layout/types';

/**
 * Edit mode on the declarative tree: pure, immutable operations
 * over a layout document — add an element (shell chrome or
 * `panel:<id>`) into a container, move a node between containers,
 * remove a node into `detached` (lossless, restorable), restore a
 * detached node, and set element props. Every operation addresses
 * nodes by their stable id (explicit or path-derived), fails
 * closed on unknown ids, and refuses to move a container into its
 * own subtree. The caller persists the returned document; the
 * profile/base document is never mutated.
 * Contract: .agents/requirements/declarative-layout.md
 */

export interface Located {
  node: LayoutNode;
  path: string;
  parent: LayoutNode | null;
  index: number;
}
