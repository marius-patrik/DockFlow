import {
  createGradientMesh,
  expandMesh,
} from './gradients';
import {
  type AppearanceItem,
  newId,
  nodeSubpaths,
  type VectorDocument,
  type VectorNode,
} from './model';
import { expandGradientBands } from './path-operations';
import { outlineStrokeFull } from './stroke-system';
/**
 * Object > Expand dialog engine (parity §6, PLAN row 40): the Fill /
 * Stroke / Gradient / Mesh toggles with Gradient -> Gradient Mesh or
 * Specify-objects, resolved against the actual selection before anything
 * mutates. Preview and apply share one validation pass, so the dialog can
 * show per-object actions, result counts, ignored-field warnings and
 * named refusals; apply is all-or-nothing (any refusal leaves the
 * document untouched).
 *
 * Expansion reuses the existing engines: gradient bands
 * (`expandGradientBands`), mesh cells (`expandMesh`), gradient-to-mesh
 * (`createGradientMesh`) and full stroke outlining (`outlineStrokeFull`,
 * dashes/caps/joins/arrowheads/variable width). Fill/stroke toggles
 * separate each appearance item into its own path object in stacking
 * order; items whose toggle is off stay together on one residual object
 * at their stacking position. Object-level opacity/blend wraps the
 * result in a group so it is applied once, not per separated item.
 *
 * Named refusals instead of silent loss: locked or missing objects,
 * symbol/placed-image/live-container nodes and live effects or brush
 * strokes (Expand Appearance first), text without glyph outlines, and
 * selections where a chosen toggle has nothing to expand. Pattern
 * fills separate but stay live (expanding pattern/brush/symbol/effect
 * artwork is the next checklist item). Dialog rendering remains.
 */

export interface ExpandDialogFields {
  fill?: boolean | undefined;
  stroke?: boolean | undefined;
  gradient?: boolean | undefined;
  mesh?: boolean | undefined;
  gradientMode?: 'mesh' | 'objects' | undefined;
  /** Gradient -> Specify: number of band objects, 2..256. */
  specifyObjects?: number | undefined;
  /** Gradient -> Gradient Mesh grid, 1..32 each. */
  meshRows?: number | undefined;
  meshCols?: number | undefined;
}

export interface ResolvedExpandFields {
  fill: boolean;
  stroke: boolean;
  gradient: boolean;
  mesh: boolean;
  gradientMode: 'mesh' | 'objects';
  specifyObjects: number;
  meshRows: number;
  meshCols: number;
}

export interface ExpandToggleState {
  key: 'fill' | 'stroke' | 'gradient' | 'mesh';
  label: string;
  available: boolean;
  defaultChecked: boolean;
  /** Why the toggle is disabled, when it is. */
  disabledReason: string | null;
}

export interface ExpandPlanEntry {
  nodeId: string;
  name: string;
  actions: string[];
  /** Top-level objects this node becomes (a wrapping group counts 1). */
  resultCount: number;
}

export interface ExpandResult {
  ok: boolean;
  document: VectorDocument;
  fields: ResolvedExpandFields | null;
  toggles: ExpandToggleState[];
  plan: ExpandPlanEntry[];
  /** Ids of produced objects (apply only; empty on preview/refusal). */
  resultIds: string[];
  warnings: string[];
  errors: string[];
}

const MAX_RESULT_NODES = 10_000;

type LeafNode = Exclude<VectorNode, { kind: 'group' }>;

const isGradientFill = (item: AppearanceItem): boolean =>
  item.kind === 'fill' && item.visible && item.paint.type === 'gradient';
const isMeshFill = (item: AppearanceItem): boolean =>
  isGradientFill(item) &&
  item.paint.type === 'gradient' &&
  item.paint.gradientType === 'mesh' &&
  item.paint.mesh !== undefined;
const isPlainGradientFill = (item: AppearanceItem): boolean =>
  isGradientFill(item) && !isMeshFill(item);
const isPaintedFill = (item: AppearanceItem): boolean =>
  item.kind === 'fill' && item.visible && item.paint.type !== 'none';
const isPaintedStroke = (item: AppearanceItem): boolean =>
  item.kind === 'stroke' &&
  item.visible &&
  item.paint.type !== 'none' &&
  (item.stroke?.weight ?? 0) > 0;

interface Target {
  node: LeafNode;
  /** Selected ancestor group id, when reached through a group. */
  viaGroup: string | null;
}

interface Collection {
  targets: Target[];
  errors: string[];
  warnings: string[];
}

const CONTAINERS: [keyof Extract<VectorNode, { kind: 'group' }>, string][] = [
  ['blend', 'blend'],
  ['envelope', 'envelope'],
  ['repeat', 'repeat'],
  ['compoundShape', 'compound shape'],
  ['livePaint', 'Live Paint group'],
  ['shaper', 'Shaper group'],
  ['symbolSet', 'symbol set'],
  ['clip', 'clipping group'],
  ['opacityMask', 'opacity-mask group'],
];
const containerKind = (node: Extract<VectorNode, { kind: 'group' }>): string | null =>
  CONTAINERS.find(([key]) => node[key])?.[1] ?? null;

/** Selected leaf nodes in document order; plain groups expand their
 * contents, live containers refuse by name. */
function collectTargets(doc: VectorDocument, nodeIds: string[]): Collection {
  const errors: string[] = [];
  const warnings: string[] = [];
  const targets: Target[] = [];
  const seen = new Set<string>();
  const selected = new Set<string>();
  for (const id of nodeIds) {
    if (selected.has(id)) warnings.push(`duplicate selection id "${id}" ignored`);
    selected.add(id);
  }
  if (selected.size === 0) errors.push('nothing selected to expand');
  const found = new Set<string>();
  const walkGroup = (
    node: Extract<VectorNode, { kind: 'group' }>,
    isSelected: boolean,
    viaGroup: string | null,
  ): void => {
    if (!isSelected && viaGroup === null) {
      walk(node.children, null);
      return;
    }
    const container = containerKind(node);
    if (container !== null) {
      errors.push(`"${node.name}" is a ${container}; Expand Appearance before Object > Expand`);
      return;
    }
    if (node.locked) {
      errors.push(`"${node.name}" is locked`);
      return;
    }
    walk(node.children, viaGroup ?? node.id);
  };
  const walkLeaf = (node: LeafNode, isSelected: boolean, viaGroup: string | null): void => {
    if ((!isSelected && viaGroup === null) || seen.has(node.id)) return;
    if (isSelected && viaGroup !== null) {
      warnings.push(`"${node.name}" is already covered by its selected group`);
    }
    seen.add(node.id);
    targets.push({ node, viaGroup });
  };
  const walk = (nodes: VectorNode[], viaGroup: string | null): void => {
    for (const node of nodes) {
      const isSelected = selected.has(node.id);
      if (isSelected) found.add(node.id);
      if (node.kind === 'group') walkGroup(node, isSelected, viaGroup);
      else walkLeaf(node, isSelected, viaGroup);
    }
  };
  walk(doc.nodes, null);
  for (const id of selected) {
    if (!found.has(id)) errors.push(`no object with id "${id}"`);
  }
  return { targets, errors, warnings };
}

/** Dialog toggle availability + Illustrator-style defaults for a selection. */
export function expandDialogToggles(doc: VectorDocument, nodeIds: string[]): ExpandToggleState[] {
  const { targets } = collectTargets(doc, nodeIds);
  const items = targets.flatMap((t) => t.node.appearance.items);
  const has = {
    fill: items.some(isPaintedFill),
    stroke: items.some(isPaintedStroke),
    gradient: items.some(isPlainGradientFill),
    mesh: items.some(isMeshFill),
  };
  const toggle = (
    key: ExpandToggleState['key'],
    label: string,
    reason: string,
  ): ExpandToggleState => ({
    key,
    label,
    available: has[key],
    defaultChecked: has[key],
    disabledReason: has[key] ? null : reason,
  });
  return [
    toggle('fill', 'Fill', 'no painted fill in the selection'),
    toggle('stroke', 'Stroke', 'no painted stroke in the selection'),
    toggle('gradient', 'Gradient', 'no gradient fill in the selection'),
    toggle('mesh', 'Mesh', 'no gradient-mesh fill in the selection'),
  ];
}

function resolveFields(
  fields: ExpandDialogFields,
  toggles: ExpandToggleState[],
): { resolved: ResolvedExpandFields; warnings: string[]; errors: string[] } {
  const warnings: string[] = [];
  const errors: string[] = [];
  const fallback = (key: ExpandToggleState['key']): boolean =>
    toggles.find((t) => t.key === key)?.defaultChecked ?? false;
  const resolved: ResolvedExpandFields = {
    fill: fields.fill ?? fallback('fill'),
    stroke: fields.stroke ?? fallback('stroke'),
    gradient: fields.gradient ?? fallback('gradient'),
    mesh: fields.mesh ?? fallback('mesh'),
    gradientMode: fields.gradientMode ?? 'objects',
    specifyObjects: fields.specifyObjects ?? 256,
    meshRows: fields.meshRows ?? 2,
    meshCols: fields.meshCols ?? 2,
  };
  const checkCount = (label: string, value: number, min: number, max: number): void => {
    if (!Number.isInteger(value) || value < min || value > max) {
      errors.push(`${label} must be a whole number from ${min} to ${max}, got ${value}`);
    }
  };
  checkCount('Specify objects', resolved.specifyObjects, 2, 256);
  checkCount('Mesh rows', resolved.meshRows, 1, 32);
  checkCount('Mesh columns', resolved.meshCols, 1, 32);
  if (!resolved.fill && !resolved.stroke && !resolved.gradient && !resolved.mesh) {
    errors.push('no Expand toggle is checked');
  }
  if (
    fields.specifyObjects !== undefined &&
    (!resolved.gradient || resolved.gradientMode !== 'objects')
  ) {
    warnings.push('Specify objects is ignored unless Gradient expands to objects');
  }
  if (
    (fields.meshRows !== undefined || fields.meshCols !== undefined) &&
    (!resolved.gradient || resolved.gradientMode !== 'mesh')
  ) {
    warnings.push('Mesh rows/columns are ignored unless Gradient expands to a gradient mesh');
  }
  for (const t of toggles) {
    if (resolved[t.key] && !t.available) {
      warnings.push(`${t.label} is checked but ${t.disabledReason ?? 'unavailable'}`);
    }
  }
  return { resolved, warnings, errors };
}

interface NodePlan {
  target: Target;
  actions: string[];
  errors: string[];
  warnings: string[];
  /** Objects produced before any opacity/blend wrapping group. */
  producedCount: number;
  wraps: boolean;
}

const needsWrap = (node: LeafNode): boolean =>
  node.appearance.opacity < 1 ||
  (node.appearance.blendMode !== undefined && node.appearance.blendMode !== 'normal') ||
  node.appearance.isolateBlending === true ||
  node.appearance.knockoutGroup === true;

interface ItemPlan {
  action: string | null;
  count: number;
  error: string | null;
  warning: string | null;
  residual: boolean;
}
const itemPlan = (partial: Partial<ItemPlan>): ItemPlan => ({
  action: null,
  count: 0,
  error: null,
  warning: null,
  residual: false,
  ...partial,
});

function planGradientItem(node: LeafNode, fields: ResolvedExpandFields): ItemPlan {
  if (fields.gradientMode === 'mesh') {
    return itemPlan({
      action: `gradient to ${fields.meshRows}x${fields.meshCols} gradient mesh`,
      count: 1,
    });
  }
  const bands = expandGradientBands(node, fields.specifyObjects);
  return bands === null
    ? itemPlan({
        error: `"${node.name}" gradient cannot expand to objects (no closed geometry)`,
      })
    : itemPlan({ action: `gradient to ${bands.length} objects`, count: bands.length });
}

function planStrokeItem(node: LeafNode, item: AppearanceItem): ItemPlan {
  if (item.brushId !== undefined) {
    return itemPlan({
      error: `"${node.name}" stroke carries a brush; Expand Appearance before Object > Expand`,
    });
  }
  const outline = item.stroke ? outlineStrokeFull(nodeSubpaths(node), item.stroke) : [];
  return outline.length === 0
    ? itemPlan({ error: `"${node.name}" stroke outlines to no geometry` })
    : itemPlan({ action: 'stroke outlined to filled path', count: 1 });
}

function planItem(
  node: LeafNode,
  item: AppearanceItem,
  fields: ResolvedExpandFields,
  gradientFill: AppearanceItem | undefined,
  meshFill: AppearanceItem | undefined,
): ItemPlan {
  if (!item.visible || item.paint.type === 'none') return itemPlan({ residual: true });
  if (item === gradientFill && fields.gradient) return planGradientItem(node, fields);
  if (item === meshFill && fields.mesh) {
    const mesh = item.paint.type === 'gradient' ? item.paint.mesh : undefined;
    const cells = (mesh?.rows ?? 0) * (mesh?.cols ?? 0);
    return itemPlan({ action: `mesh to ${cells} cell objects`, count: cells });
  }
  if (item.kind === 'fill' && fields.fill && isPaintedFill(item)) {
    const pattern = item.paint.type === 'pattern';
    return itemPlan({
      action: pattern ? 'fill separated (pattern stays live)' : 'fill separated',
      count: 1,
      warning: pattern ? `"${node.name}" pattern fill separates but stays live` : null,
    });
  }
  if (item.kind === 'stroke' && fields.stroke && isPaintedStroke(item)) {
    return planStrokeItem(node, item);
  }
  return itemPlan({ residual: true });
}

function nodeRefusals(node: LeafNode): string[] {
  const errors: string[] = [];
  if (node.locked) errors.push(`"${node.name}" is locked`);
  if ((node.appearance.effects ?? []).some((e) => e.visible)) {
    errors.push(`"${node.name}" has live effects; Expand Appearance before Object > Expand`);
  }
  if (node.kind === 'text' && (node.glyphSubpaths ?? []).length === 0) {
    errors.push(`"${node.name}" has no glyph outlines to expand`);
  }
  return errors;
}

function planNode(target: Target, fields: ResolvedExpandFields): NodePlan {
  const { node } = target;
  if (node.kind === 'symbol' || node.kind === 'image') {
    const what = node.kind === 'symbol' ? 'symbol instance' : 'placed image';
    return {
      target,
      actions: [],
      errors: [`"${node.name}" is a ${what}; Expand Appearance before Object > Expand`],
      warnings: [],
      producedCount: 0,
      wraps: false,
    };
  }
  const items = node.appearance.items;
  const plans = items.map((item) =>
    planItem(node, item, fields, items.find(isPlainGradientFill), items.find(isMeshFill)),
  );
  const actions = plans.flatMap((p) => (p.action ? [p.action] : []));
  const errors = [...nodeRefusals(node), ...plans.flatMap((p) => (p.error ? [p.error] : []))];
  const warnings = plans.flatMap((p) => (p.warning ? [p.warning] : []));
  let producedCount = plans.reduce((sum, p) => sum + p.count, 0);
  if (plans.some((p) => p.residual) && actions.length > 0) {
    actions.push('remaining appearance kept on one object');
    producedCount += 1;
  }
  if (actions.length === 0 && errors.length === 0) {
    errors.push(`"${node.name}" has nothing the checked toggles can expand`);
  }
  return { target, actions, errors, warnings, producedCount, wraps: needsWrap(node) };
}

function validate(
  doc: VectorDocument,
  nodeIds: string[],
  fields: ExpandDialogFields,
): {
  toggles: ExpandToggleState[];
  resolved: ResolvedExpandFields;
  plans: NodePlan[];
  warnings: string[];
  errors: string[];
} {
  const toggles = expandDialogToggles(doc, nodeIds);
  const { resolved, warnings, errors } = resolveFields(fields, toggles);
  const collected = collectTargets(doc, nodeIds);
  warnings.push(...collected.warnings);
  errors.push(...collected.errors);
  const plans = collected.targets.map((t) => planNode(t, resolved));
  for (const plan of plans) {
    warnings.push(...plan.warnings);
    errors.push(...plan.errors);
  }
  const total = plans.reduce((sum, p) => sum + p.producedCount, 0);
  if (total > MAX_RESULT_NODES) {
    errors.push(`expansion would produce ${total} objects (limit ${MAX_RESULT_NODES})`);
  }
  return { toggles, resolved, plans, warnings, errors };
}

/** Preview the Expand dialog outcome without mutating the document. */
export function previewExpand(
  doc: VectorDocument,
  nodeIds: string[],
  fields: ExpandDialogFields = {},
): ExpandResult {
  const { toggles, resolved, plans, warnings, errors } = validate(doc, nodeIds, fields);
  return {
    ok: errors.length === 0,
    document: doc,
    fields: resolved,
    toggles,
    plan: plans.map((p) => ({
      nodeId: p.target.node.id,
      name: p.target.node.name,
      actions: p.actions,
      resultCount: p.wraps && p.producedCount > 1 ? 1 : p.producedCount,
    })),
    resultIds: [],
    warnings,
    errors,
  };
}

const pathNode = (
  source: LeafNode,
  name: string,
  subpaths: ReturnType<typeof nodeSubpaths>,
  items: AppearanceItem[],
): VectorNode => ({
  kind: 'path',
  id: newId('path'),
  name,
  subpaths,
  appearance: { items, opacity: 1 },
  visible: source.visible,
  locked: false,
  ...(source.layerId !== undefined ? { layerId: source.layerId } : {}),
});

function expandLeaf(
  doc: VectorDocument,
  node: LeafNode,
  fields: ResolvedExpandFields,
): VectorNode[] {
  const items = node.appearance.items;
  const gradientFill = items.find(isPlainGradientFill);
  const meshFill = items.find(isMeshFill);
  const gradientActs = fields.gradient && gradientFill !== undefined;
  const meshActs = fields.mesh && meshFill !== undefined;
  const subpaths = nodeSubpaths(node);
  // Items are top-first; slots are collected per item and emitted
  // bottom-first so stacking is preserved. Residual (unexpanded) items
  // stay together on one object at their topmost item's slot.
  const slots: { itemIndex: number; nodes: VectorNode[] }[] = [];
  const residualItems: AppearanceItem[] = [];
  items.forEach((item, itemIndex) => {
    if (item === gradientFill && gradientActs && item.paint.type === 'gradient') {
      if (fields.gradientMode === 'objects') {
        const bands = expandGradientBands(node, fields.specifyObjects) ?? [];
        slots.push({
          itemIndex,
          nodes: bands.map((band) => {
            if (band.kind === 'group' && band.children[0]) {
              // Bands carry only their band fill; other items are handled
              // as their own separated/residual objects.
              band.children[0] = {
                ...band.children[0],
                appearance: {
                  ...band.children[0].appearance,
                  items: band.children[0].appearance.items.filter(
                    (i) => i.kind === 'fill' && i.paint.type === 'solid',
                  ),
                },
              };
            }
            return { ...band, visible: node.visible, locked: false };
          }),
        });
      } else {
        slots.push({
          itemIndex,
          nodes: [
            pathNode(node, `${node.name} mesh`, subpaths, [
              {
                ...item,
                id: newId('fill'),
                paint: createGradientMesh(item.paint, fields.meshRows, fields.meshCols),
              },
            ]),
          ],
        });
      }
      return;
    }
    if (item === meshFill && meshActs) {
      const cells = expandMesh({ ...doc, nodes: [node] }, node.id).nodes;
      slots.push({
        itemIndex,
        nodes: cells.map((cell) => ({ ...cell, visible: node.visible })),
      });
      return;
    }
    if (item.kind === 'fill' && fields.fill && isPaintedFill(item)) {
      slots.push({
        itemIndex,
        nodes: [pathNode(node, `${node.name} fill`, subpaths, [{ ...item, id: newId('fill') }])],
      });
      return;
    }
    if (item.kind === 'stroke' && fields.stroke && isPaintedStroke(item) && item.stroke) {
      slots.push({
        itemIndex,
        nodes: [
          pathNode(node, `${node.name} stroke`, outlineStrokeFull(subpaths, item.stroke), [
            {
              id: newId('fill'),
              kind: 'fill',
              paint: item.paint,
              opacity: item.opacity,
              blendMode: item.blendMode,
              visible: true,
              ...(item.overprint !== undefined ? { overprint: item.overprint } : {}),
            },
          ]),
        ],
      });
      return;
    }
    residualItems.push(item);
  });
  if (residualItems.length > 0) {
    slots.push({
      itemIndex: Math.min(...residualItems.map((i) => items.indexOf(i))),
      nodes: [pathNode(node, node.name, subpaths, residualItems)],
    });
  }
  const produced = slots.sort((a, b) => b.itemIndex - a.itemIndex).flatMap((slot) => slot.nodes);
  if (needsWrap(node) && produced.length > 1) {
    return [
      {
        kind: 'group',
        id: newId('group'),
        name: node.name,
        children: produced,
        appearance: {
          items: [],
          opacity: node.appearance.opacity,
          ...(node.appearance.blendMode !== undefined
            ? { blendMode: node.appearance.blendMode }
            : {}),
          ...(node.appearance.isolateBlending !== undefined
            ? { isolateBlending: node.appearance.isolateBlending }
            : {}),
          ...(node.appearance.knockoutGroup !== undefined
            ? { knockoutGroup: node.appearance.knockoutGroup }
            : {}),
        },
        visible: node.visible,
        locked: false,
        ...(node.layerId !== undefined ? { layerId: node.layerId } : {}),
      },
    ];
  }
  if (produced.length === 1 && produced[0]) {
    produced[0] = {
      ...produced[0],
      appearance: { ...produced[0].appearance, opacity: node.appearance.opacity },
    };
  }
  return produced;
}

/** Apply Object > Expand; all-or-nothing on any named refusal. */
export function applyExpand(
  doc: VectorDocument,
  nodeIds: string[],
  fields: ExpandDialogFields = {},
): ExpandResult {
  const preview = previewExpand(doc, nodeIds, fields);
  if (!preview.ok || preview.fields === null) return preview;
  const resolved = preview.fields;
  const selected = new Set(nodeIds);
  const resultIds: string[] = [];
  const transform = (nodes: VectorNode[], viaGroup: boolean): VectorNode[] =>
    nodes.flatMap((node) => {
      if (node.kind === 'group') {
        if (selected.has(node.id) || viaGroup) {
          return [{ ...node, children: transform(node.children, true) }];
        }
        return [{ ...node, children: transform(node.children, false) }];
      }
      if (selected.has(node.id) || viaGroup) {
        const produced = expandLeaf(doc, node, resolved);
        resultIds.push(...produced.map((p) => p.id));
        return produced;
      }
      return [node];
    });
  return {
    ...preview,
    document: { ...doc, nodes: transform(doc.nodes, false) },
    resultIds,
  };
}
