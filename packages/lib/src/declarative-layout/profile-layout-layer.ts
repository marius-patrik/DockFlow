import { WHOLE_SHELL_SEED_KEYS } from './whole-shell-layout-document';

/**
 * A profile's layout layer as data (PLAN 27): the shape every profile
 * already ships (`{ kind: 'layout', label, settings }`, builtin
 * `layout.yaml` / user profile folders / profile zips) plus the tree
 * forms it may now carry — a full `root` tree, a `patch` of subtrees
 * by node id over the parent layer, or an explicit tree inside
 * `settings['general.declarativeLayout']`. Structure lives in the
 * tree; `settings` carries the layer's non-structural values.
 * Contract: .agents/requirements/declarative-layout.md
 */
export interface ProfileLayoutLayer {
  label?: string | undefined;
  settings?: Record<string, unknown> | undefined;
  /** Full explicit tree; replaces any parent layer's root. */
  root?: unknown;
  /** Subtree replacements by node id; `null` removes the node. */
  patch?: Record<string, unknown> | undefined;
  /** Nodes kept out of the tree for restore (hidden surfaces). */
  detached?: unknown;
}

/**
 * Settings keys that encode structure. A profile layer's tree is the
 * structure, so these never ride along as plain settings in a layout
 * document: the v8 region lists and the placement seeds are consumed
 * into the tree, and the tree itself is the document.
 */
export const LAYOUT_STRUCTURAL_SETTING_KEYS: readonly string[] = [
  'general.shellLayout',
  'general.declarativeLayout',
  ...WHOLE_SHELL_SEED_KEYS,
  'appearance.titlebarVisible',
  'appearance.statusbarVisible',
];
