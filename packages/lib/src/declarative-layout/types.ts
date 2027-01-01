/**
 * Declarative layout document (row 134, slice 1): composition as data.
 * The app ships elements + a renderer; layout.json declares the tree.
 * Structure only — runtime state and settings values stay in their layers.
 * Contract: .agents/requirements/declarative-layout.md
 */

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface LayoutSizeSpec {
  basis?: string | undefined;
  grow?: number | undefined;
  shrink?: number | undefined;
  min?: string | undefined;
  max?: string | undefined;
}

export interface LayoutElementStyle {
  background?: string | undefined;
  padding?: number | undefined;
  radius?: number | undefined;
  opacity?: number | undefined;
  marginAuto?: boolean | undefined;
  margin?: number | undefined;
  borderWidth?: number | undefined;
  borderColor?: string | undefined;
  gap?: number | undefined;
  fontSize?: number | undefined;
  fontWeight?: number | undefined;
}

interface NodeBase {
  id?: string | undefined;
  size?: LayoutSizeSpec | undefined;
  /** When-clause over context keys, same language as keybindings. */
  when?: string | undefined;
  /** Unknown keys preserved verbatim for forward compatibility. */
  extra?: Record<string, JsonValue> | undefined;
}

export interface LayoutElementNode extends NodeBase {
  element: string;
  props?: Record<string, JsonValue> | undefined;
  style?: LayoutElementStyle | undefined;
}

export interface LayoutContainerNode extends NodeBase {
  container: 'row' | 'column' | 'stack' | 'grid' | 'overlay';
  children: LayoutNode[];
  gap?: string | undefined;
  align?: 'start' | 'center' | 'end' | 'stretch' | undefined;
}

export interface LayoutSplitPane {
  node: LayoutNode;
  size?: LayoutSizeSpec | undefined;
  collapsible?: boolean | undefined;
}

export interface LayoutSplitNode extends NodeBase {
  split: 'horizontal' | 'vertical';
  panes: LayoutSplitPane[];
}

export interface LayoutWindowAreaNode extends NodeBase {
  windowArea: true;
}

export type LayoutNode =
  LayoutElementNode | LayoutContainerNode | LayoutSplitNode | LayoutWindowAreaNode;

export interface LayoutDocument {
  kind: 'layout';
  version: 1;
  label?: string | undefined;
  root: LayoutNode;
  /** Non-structural settings this layer sets. */
  settings?: Record<string, JsonValue> | undefined;
  /** Nodes not in the tree (e.g. hidden v8 regions), kept for restore. */
  detached?: LayoutNode[] | undefined;
  extra?: Record<string, JsonValue> | undefined;
}
