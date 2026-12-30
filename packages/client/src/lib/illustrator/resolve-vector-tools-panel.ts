/**
 * Tools-panel layout engine (parity §23): single/double column and
 * basic vs advanced toolbar, with a custom toolbar override.
 *
 * The workspace settings already persist `toolbarColumns` and
 * `toolsMode` (and custom workspaces carry a `customToolbar` id
 * list), but nothing resolved them into what the tool rail shows.
 * This pure resolver is that missing step; binding it to the rail
 * in `illustrator-view.tsx` is the named follow-up.
 *
 * Stock-preserving: an unset or unrecognised mode resolves to
 * `advanced` (every tool, the current rail) and unset columns to
 * one column, so only an explicit basic/custom choice ever hides a
 * tool. The active tool is always kept visible, so switching to
 * basic mid-edit never strands the tool in use.
 */

/** Core tool ids shown by the basic toolbar, in rail order. */
export const VECTOR_BASIC_TOOL_IDS: readonly string[] = [
  'select',
  'direct',
  'lasso',
  'pen',
  'add-anchor',
  'delete-anchor',
  'anchor-point',
  'pencil',
  'paintbrush',
  'blob',
  'eraser',
  'scissors',
  'rect',
  'ellipse',
  'line',
  'text',
  'gradient',
  'eyedropper',
  'free-transform',
  'artboard',
];

export interface VectorToolsPanelInput<Tool extends { id: string }> {
  /** Every tool the rail can show, in rail order. */
  tools: readonly Tool[];
  /** Persisted `toolsMode`; anything but 'basic' means advanced. */
  mode?: unknown;
  /** Persisted `toolbarColumns`; anything but 2 means one column. */
  columns?: unknown;
  /** Custom-workspace toolbar ids; non-empty valid list wins. */
  customToolbar?: unknown;
  /** Tool currently in use; always kept visible. */
  activeToolId?: unknown;
}

export interface VectorToolsPanel<Tool extends { id: string }> {
  source: 'basic' | 'advanced' | 'custom';
  columns: 1 | 2;
  /** Visible tools in display order. */
  tools: Tool[];
  /** Visible tools chunked into rows of `columns`. */
  rows: Tool[][];
  /** Input tools not shown, in input order. */
  hiddenToolIds: string[];
  /** Custom-toolbar ids dropped as unknown or duplicated. */
  droppedCustomIds: string[];
  /** True when the active tool was appended to stay visible. */
  activeForcedVisible: boolean;
}

/** Resolve a custom-toolbar id list against known tools. */
function resolveCustomToolbar<Tool extends { id: string }>(
  customToolbar: unknown,
  byId: Map<string, Tool>,
): { tools: Tool[]; droppedCustomIds: string[] } {
  const tools: Tool[] = [];
  const droppedCustomIds: string[] = [];
  if (!Array.isArray(customToolbar)) return { tools, droppedCustomIds };
  const seen = new Set<string>();
  for (const id of customToolbar) {
    if (typeof id !== 'string' || !id) continue;
    const tool = byId.get(id);
    if (!tool || seen.has(id)) {
      if (!droppedCustomIds.includes(id)) droppedCustomIds.push(id);
      continue;
    }
    seen.add(id);
    tools.push(tool);
  }
  return { tools, droppedCustomIds };
}

export function resolveVectorToolsPanel<Tool extends { id: string }>(
  input: VectorToolsPanelInput<Tool>,
): VectorToolsPanel<Tool> {
  const columns: 1 | 2 = input.columns === 2 ? 2 : 1;

  // First occurrence wins; duplicate ids never render twice.
  const byId = new Map<string, Tool>();
  for (const tool of input.tools) {
    if (tool && typeof tool.id === 'string' && tool.id && !byId.has(tool.id)) {
      byId.set(tool.id, tool);
    }
  }
  const all = [...byId.values()];

  const custom = resolveCustomToolbar(input.customToolbar, byId);
  const droppedCustomIds = custom.droppedCustomIds;
  let source: VectorToolsPanel<Tool>['source'] = input.mode === 'basic' ? 'basic' : 'advanced';
  let visible: Tool[] | undefined;

  // A custom list with no surviving ids falls back to the mode
  // set instead of rendering an empty rail.
  if (custom.tools.length > 0) {
    source = 'custom';
    visible = custom.tools;
  }

  if (!visible) {
    visible =
      source === 'basic' ? all.filter((tool) => VECTOR_BASIC_TOOL_IDS.includes(tool.id)) : all;
  }

  let activeForcedVisible = false;
  if (typeof input.activeToolId === 'string' && input.activeToolId) {
    const active = byId.get(input.activeToolId);
    if (active && !visible.some((tool) => tool.id === active.id)) {
      visible = [...visible, active];
      activeForcedVisible = true;
    }
  }

  const visibleIds = new Set(visible.map((tool) => tool.id));
  const rows: Tool[][] = [];
  for (let i = 0; i < visible.length; i += columns) {
    rows.push(visible.slice(i, i + columns));
  }

  return {
    source,
    columns,
    tools: visible,
    rows,
    hiddenToolIds: all.filter((tool) => !visibleIds.has(tool.id)).map((tool) => tool.id),
    droppedCustomIds,
    activeForcedVisible,
  };
}
