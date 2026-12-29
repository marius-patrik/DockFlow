import { applyGraphicStyle, BUILTIN_GRAPHIC_STYLES, cloneAppearance } from './appearance';
import { EFFECT_LABELS } from './effect-catalog';
import {
  type Appearance,
  defaultAppearance,
  fillItem,
  type GraphicStyle,
  newId,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from './model';

/**
 * Appearance panel stack + graphic styles (parity §7, slice 20). Pure
 * functions shared by the panel and the server router, so MCP agents
 * and humans edit appearance through exactly the same semantics.
 * Rows are top-first (panel order = paint order, top row paints last);
 * the opacity row is pinned at the bottom as in Illustrator.
 */

export interface AppearanceRow {
  type: 'opacity' | 'item' | 'effect';
  id: string;
  label: string;
  visible: boolean;
}

/** Repaired unified order: known ids once, missing rows appended. */
export function repairedStackOrder(appearance: Appearance): string[] {
  const known = new Set([
    ...appearance.items.map((item) => item.id),
    ...(appearance.effects ?? []).map((effect) => effect.id),
  ]);
  const order: string[] = [];
  for (const id of appearance.stackOrder ?? []) {
    if (known.has(id) && !order.includes(id)) order.push(id);
  }
  for (const item of appearance.items) if (!order.includes(item.id)) order.push(item.id);
  for (const effect of appearance.effects ?? []) {
    if (!order.includes(effect.id)) order.push(effect.id);
  }
  return order;
}

/** Keep items/effects relative order in sync with the unified order. */
function syncArrays(appearance: Appearance, order: string[]): Appearance {
  const rank = new Map(order.map((id, index) => [id, index]));
  const byRank = (a: { id: string }, b: { id: string }) =>
    (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0);
  return {
    ...appearance,
    stackOrder: order,
    items: [...appearance.items].sort(byRank),
    effects: appearance.effects ? [...appearance.effects].sort(byRank) : undefined,
  };
}

export function appearanceRows(appearance: Appearance): AppearanceRow[] {
  const rows: AppearanceRow[] = [];
  for (const id of repairedStackOrder(appearance)) {
    const item = appearance.items.find((entry) => entry.id === id);
    if (item) {
      rows.push({
        type: 'item',
        id,
        label:
          item.kind === 'stroke'
            ? `Stroke ${item.stroke?.weight ?? 1.5}pt · ${item.paint.type}`
            : `Fill · ${item.paint.type}`,
        visible: item.visible,
      });
      continue;
    }
    const effect = (appearance.effects ?? []).find((entry) => entry.id === id);
    if (effect) {
      rows.push({
        type: 'effect',
        id,
        label: `fx · ${EFFECT_LABELS[effect.kind]}`,
        visible: effect.visible,
      });
    }
  }
  rows.push({
    type: 'opacity',
    id: 'opacity',
    label: `Opacity ${Math.round(appearance.opacity * 100)}%`,
    visible: true,
  });
  return rows;
}

/** Drag reorder: move a row to a new top-first index (opacity pinned). */
export function reorderAppearanceRow(
  appearance: Appearance,
  rowId: string,
  toIndex: number,
): Appearance {
  const order = repairedStackOrder(appearance);
  const from = order.indexOf(rowId);
  if (from < 0) return appearance;
  order.splice(from, 1);
  const target = Math.min(order.length, Math.max(0, Math.trunc(toIndex) || 0));
  order.splice(target, 0, rowId);
  return syncArrays(appearance, order);
}

export function moveAppearanceRow(
  appearance: Appearance,
  rowId: string,
  delta: -1 | 1,
): Appearance {
  const order = repairedStackOrder(appearance);
  const index = order.indexOf(rowId);
  if (index < 0) return appearance;
  return reorderAppearanceRow(appearance, rowId, index + delta);
}

/** Duplicate an item/effect row directly above itself (Alt-drag copy). */
export function duplicateAppearanceRow(appearance: Appearance, rowId: string): Appearance {
  const order = repairedStackOrder(appearance);
  const index = order.indexOf(rowId);
  if (index < 0) return appearance;
  const item = appearance.items.find((entry) => entry.id === rowId);
  const effect = (appearance.effects ?? []).find((entry) => entry.id === rowId);
  if (!item && !effect) return appearance;
  const copyId = newId(item ? item.kind : 'effect');
  const next: Appearance = {
    ...appearance,
    items: item
      ? [...appearance.items, { ...structuredClone(item), id: copyId }]
      : appearance.items,
    effects: effect
      ? [...(appearance.effects ?? []), { ...structuredClone(effect), id: copyId }]
      : appearance.effects,
  };
  order.splice(index, 0, copyId);
  return syncArrays(next, order);
}

export function removeAppearanceRow(appearance: Appearance, rowId: string): Appearance {
  const order = repairedStackOrder(appearance).filter((id) => id !== rowId);
  return syncArrays(
    {
      ...appearance,
      items: appearance.items.filter((item) => item.id !== rowId),
      effects: (appearance.effects ?? []).filter((effect) => effect.id !== rowId),
    },
    order,
  );
}

// --- Node tree helpers -----------------------------------------------------

export function findVectorNode(nodes: VectorNode[], id: string): VectorNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.kind === 'group') {
      const found = findVectorNode(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

function mapVectorNodes(nodes: VectorNode[], fn: (node: VectorNode) => VectorNode): VectorNode[] {
  return nodes.map((node) => {
    const mapped = fn(node);
    if (mapped.kind === 'group') {
      return { ...mapped, children: mapVectorNodes(mapped.children, fn) };
    }
    return mapped;
  });
}

function ancestorGroup(doc: VectorDocument, nodeId: string): VectorNode | null {
  const walk = (nodes: VectorNode[], parent: VectorNode | null): VectorNode | null => {
    for (const node of nodes) {
      if (node.id === nodeId) return node.kind === 'group' ? node : parent;
      if (node.kind === 'group') {
        const found = walk(node.children, node);
        if (found) return found;
      }
    }
    return null;
  };
  return walk(doc.nodes, null);
}

/** Copy one appearance row (fill/stroke/effect) onto another object. */
export function copyAppearanceRowToNode(
  doc: VectorDocument,
  sourceNodeId: string,
  rowId: string,
  targetNodeId: string,
): VectorDocument {
  const source = findVectorNode(doc.nodes, sourceNodeId);
  if (!source || !findVectorNode(doc.nodes, targetNodeId)) return doc;
  const item = source.appearance.items.find((entry) => entry.id === rowId);
  const effect = (source.appearance.effects ?? []).find((entry) => entry.id === rowId);
  if (!item && !effect) return doc;
  const copyId = newId(item ? item.kind : 'effect');
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) => {
      if (node.id !== targetNodeId) return node;
      const appearance: Appearance = {
        ...node.appearance,
        items: item
          ? [{ ...structuredClone(item), id: copyId }, ...node.appearance.items]
          : node.appearance.items,
        effects: effect
          ? [{ ...structuredClone(effect), id: copyId }, ...(node.appearance.effects ?? [])]
          : node.appearance.effects,
      };
      return {
        ...node,
        appearance: syncArrays(appearance, [copyId, ...repairedStackOrder(node.appearance)]),
      };
    }),
  };
}

/** Copy a whole appearance onto another object (eyedropper pick). */
export function copyAppearanceToNode(
  doc: VectorDocument,
  sourceNodeId: string,
  targetNodeId: string,
): VectorDocument {
  const source = findVectorNode(doc.nodes, sourceNodeId);
  if (!source) return doc;
  const appearance = cloneAppearance(source.appearance);
  appearance.items = appearance.items.map((item) => ({ ...item, id: newId(item.kind) }));
  appearance.effects = (appearance.effects ?? []).map((effect) => ({
    ...effect,
    id: newId('effect'),
  }));
  appearance.stackOrder = undefined;
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) =>
      node.id === targetNodeId ? { ...node, appearance } : node,
    ),
  };
}

// --- Targets (object / group / layer) ---------------------------------------

export type AppearanceTargetKind = 'object' | 'group' | 'layer';
export interface AppearanceTarget {
  kind: AppearanceTargetKind;
  id: string;
  label: string;
  appearance: Appearance;
}

export function appearanceTarget(
  doc: VectorDocument,
  nodeId: string | null,
  kind: AppearanceTargetKind,
): AppearanceTarget | null {
  const node = nodeId ? findVectorNode(doc.nodes, nodeId) : null;
  if (kind === 'object') {
    return node
      ? { kind, id: node.id, label: `${node.name} (${node.kind})`, appearance: node.appearance }
      : null;
  }
  if (kind === 'group') {
    const group = node ? ancestorGroup(doc, node.id) : null;
    return group
      ? { kind, id: group.id, label: `${group.name} (group)`, appearance: group.appearance }
      : null;
  }
  const layer =
    doc.layers.find((entry) => entry.id === (node?.layerId ?? doc.activeLayerId)) ?? doc.layers[0];
  if (!layer) return null;
  return {
    kind,
    id: layer.id,
    label: `${layer.name} (layer)`,
    appearance: layer.appearance ?? { items: [], opacity: 1 },
  };
}

export function setAppearanceTarget(
  doc: VectorDocument,
  target: Pick<AppearanceTarget, 'kind' | 'id'>,
  appearance: Appearance,
): VectorDocument {
  if (target.kind === 'layer') {
    return {
      ...doc,
      layers: doc.layers.map((layer) =>
        layer.id === target.id ? { ...layer, appearance } : layer,
      ),
    };
  }
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) =>
      node.id === target.id ? { ...node, appearance } : node,
    ),
  };
}

// --- Graphic styles ----------------------------------------------------------

export function allGraphicStyles(doc: VectorDocument): GraphicStyle[] {
  return [...BUILTIN_GRAPHIC_STYLES, ...doc.graphicStyles];
}

export function filterGraphicStyles(styles: GraphicStyle[], query: string): GraphicStyle[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return styles;
  return styles.filter(
    (style) =>
      style.name.toLowerCase().includes(needle) ||
      (style.library ?? '').toLowerCase().includes(needle),
  );
}

export function createGraphicStyle(
  doc: VectorDocument,
  nodeId: string,
  name?: string,
): VectorDocument {
  const node = findVectorNode(doc.nodes, nodeId);
  if (!node) return doc;
  const style: GraphicStyle = {
    id: newId('style'),
    name: name?.trim() || `Style ${doc.graphicStyles.length + 1}`,
    appearance: cloneAppearance(node.appearance),
    applyScope: 'replace',
  };
  style.appearance.graphicStyleId = undefined;
  return {
    ...doc,
    graphicStyles: [...doc.graphicStyles, style],
    nodes: mapVectorNodes(doc.nodes, (entry) =>
      entry.id === nodeId
        ? { ...entry, appearance: { ...entry.appearance, graphicStyleId: style.id } }
        : entry,
    ),
  };
}

export function applyGraphicStyleToNodes(
  doc: VectorDocument,
  styleId: string,
  nodeIds: string[],
  mode?: 'replace' | 'add',
): VectorDocument {
  const style = allGraphicStyles(doc).find((entry) => entry.id === styleId);
  if (!style) return doc;
  const effective = mode ?? style.applyScope ?? 'replace';
  const ids = new Set(nodeIds);
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) => {
      if (!ids.has(node.id)) return node;
      const applied = applyGraphicStyle(node, style, effective);
      return {
        ...applied,
        appearance: {
          ...applied.appearance,
          graphicStyleId: effective === 'replace' ? style.id : node.appearance.graphicStyleId,
        },
      };
    }),
  };
}

/** Redefine a style from a node; linked nodes re-apply the new look. */
export function redefineGraphicStyle(
  doc: VectorDocument,
  styleId: string,
  nodeId: string,
): VectorDocument {
  const node = findVectorNode(doc.nodes, nodeId);
  if (!node || !doc.graphicStyles.some((style) => style.id === styleId)) return doc;
  const appearance = cloneAppearance(node.appearance);
  appearance.graphicStyleId = undefined;
  const next: VectorDocument = {
    ...doc,
    graphicStyles: doc.graphicStyles.map((style) =>
      style.id === styleId ? { ...style, appearance } : style,
    ),
  };
  const linked: string[] = [];
  mapVectorNodes(next.nodes, (entry) => {
    if (entry.appearance.graphicStyleId === styleId && entry.id !== nodeId) linked.push(entry.id);
    return entry;
  });
  return applyGraphicStyleToNodes(next, styleId, linked, 'replace');
}

export function duplicateGraphicStyle(doc: VectorDocument, styleId: string): VectorDocument {
  const style = allGraphicStyles(doc).find((entry) => entry.id === styleId);
  if (!style) return doc;
  return {
    ...doc,
    graphicStyles: [
      ...doc.graphicStyles,
      {
        ...structuredClone(style),
        id: newId('style'),
        name: `${style.name} copy`,
        builtin: undefined,
      },
    ],
  };
}

export function deleteGraphicStyle(doc: VectorDocument, styleId: string): VectorDocument {
  return {
    ...doc,
    graphicStyles: doc.graphicStyles.filter((style) => style.id !== styleId),
    nodes: mapVectorNodes(doc.nodes, (node) =>
      node.appearance.graphicStyleId === styleId
        ? { ...node, appearance: { ...node.appearance, graphicStyleId: undefined } }
        : node,
    ),
  };
}

export function setGraphicStyleOptions(
  doc: VectorDocument,
  styleId: string,
  options: { name?: string; applyScope?: 'replace' | 'add' },
): VectorDocument {
  return {
    ...doc,
    graphicStyles: doc.graphicStyles.map((style) =>
      style.id === styleId
        ? {
            ...style,
            name: options.name?.trim() || style.name,
            applyScope: options.applyScope ?? style.applyScope,
          }
        : style,
    ),
  };
}

export function breakGraphicStyleLink(doc: VectorDocument, nodeId: string): VectorDocument {
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) =>
      node.id === nodeId
        ? { ...node, appearance: { ...node.appearance, graphicStyleId: undefined } }
        : node,
    ),
  };
}

// --- Libraries ---------------------------------------------------------------

const libraryStyle = (
  id: string,
  name: string,
  library: string,
  appearance: Appearance,
): GraphicStyle => ({ id, name, library, builtin: true, applyScope: 'replace', appearance });

export const GRAPHIC_STYLE_LIBRARIES: [
  { name: string; styles: GraphicStyle[] },
  ...{ name: string; styles: GraphicStyle[] }[],
] = [
  { name: 'Basic', styles: BUILTIN_GRAPHIC_STYLES },
  {
    name: 'Buttons',
    styles: [
      libraryStyle('style-button-primary', 'Primary button', 'Buttons', {
        opacity: 1,
        items: [strokeItem(solidPaint('#1864ab'), 1), fillItem(solidPaint('#228be6'))],
      }),
      libraryStyle('style-button-outline', 'Outline button', 'Buttons', {
        opacity: 1,
        items: [strokeItem(solidPaint('#228be6'), 2), fillItem(solidPaint('#ffffff'))],
      }),
      libraryStyle('style-button-danger', 'Danger button', 'Buttons', {
        opacity: 1,
        items: [strokeItem(solidPaint('#c92a2a'), 1), fillItem(solidPaint('#fa5252'))],
      }),
    ],
  },
  {
    name: 'Text effects',
    styles: [
      libraryStyle('style-text-shadow', 'Offset shadow text', 'Text effects', {
        opacity: 1,
        items: [fillItem(solidPaint('#1c1c1e'))],
        effects: [
          {
            id: 'effect-text-shadow',
            kind: 'drop-shadow',
            visible: true,
            opacity: 0.45,
            offsetX: 3,
            offsetY: 3,
            blur: 2,
            color: '#000000',
            blendMode: 'multiply',
          },
        ],
      }),
      libraryStyle('style-text-outline', 'Outlined text', 'Text effects', {
        opacity: 1,
        items: [strokeItem(solidPaint('#1c1c1e'), 2), fillItem(solidPaint('#ffd43b'))],
      }),
    ],
  },
];

/** Open a built-in library set into the document (fresh ids, deduped). */
export function openGraphicStyleLibrary(doc: VectorDocument, name: string): VectorDocument {
  const library = GRAPHIC_STYLE_LIBRARIES.find((entry) => entry.name === name);
  if (!library) return doc;
  const existing = new Set(doc.graphicStyles.map((style) => style.name));
  const added = library.styles
    .filter((style) => !existing.has(style.name))
    .map((style) => ({ ...structuredClone(style), id: newId('style'), builtin: undefined }));
  return { ...doc, graphicStyles: [...doc.graphicStyles, ...added] };
}

export function exportGraphicStyleLibrary(doc: VectorDocument, name?: string): string {
  const styles = name
    ? doc.graphicStyles.filter((style) => (style.library ?? 'Document') === name)
    : doc.graphicStyles;
  return JSON.stringify(
    { format: 'dockflow-graphic-styles', version: 1, name: name ?? 'Document', styles },
    null,
    2,
  );
}

export function importGraphicStyleLibrary(doc: VectorDocument, json: string): VectorDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Graphic style library is not valid JSON');
  }
  const record = parsed as { format?: unknown; name?: unknown; styles?: unknown };
  if (record.format !== 'dockflow-graphic-styles' || !Array.isArray(record.styles)) {
    throw new Error('Not a dockflow-graphic-styles library file');
  }
  const library = typeof record.name === 'string' ? record.name : 'Imported';
  const styles: GraphicStyle[] = [];
  for (const raw of record.styles.slice(0, 512)) {
    const style = raw as Partial<GraphicStyle>;
    if (typeof style.name !== 'string' || !style.appearance?.items) continue;
    styles.push({
      id: newId('style'),
      name: style.name.slice(0, 200),
      library,
      applyScope: style.applyScope === 'add' ? 'add' : 'replace',
      appearance: cloneAppearance(style.appearance),
    });
  }
  if (styles.length === 0) throw new Error('Library contains no graphic styles');
  return { ...doc, graphicStyles: [...doc.graphicStyles, ...styles] };
}

// --- Default appearance --------------------------------------------------------

export function documentDefaultAppearance(doc: VectorDocument): Appearance {
  return doc.defaultAppearance ? cloneAppearance(doc.defaultAppearance) : defaultAppearance();
}

export function setDefaultAppearance(
  doc: VectorDocument,
  appearance: Appearance | null,
): VectorDocument {
  return { ...doc, defaultAppearance: appearance ? cloneAppearance(appearance) : undefined };
}
