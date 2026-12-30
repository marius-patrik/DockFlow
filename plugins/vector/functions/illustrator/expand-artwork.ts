import { expandStrokeItem } from './brushes';
import {
  expandAppearance,
  expandSymbolInstance,
} from './evaluate';
import {
  type AppearanceItem,
  newId,
  nodeBounds,
  nodeSubpaths,
  type VectorDocument,
  type VectorNode,
} from './model';
import {
  expandPattern,
  patternPlacements,
} from './patterns';
/**
 * Expand pattern / brush stroke / symbol / live effect to editable
 * paths (parity §6, PLAN row 40): the unified Object > Expand
 * Appearance artwork step the expand-dialog toggles deliberately left
 * live. Each kind can be switched off; switched-off artwork stays live
 * and is named in the plan, never silently dropped.
 *
 * Preview and apply share one validation + transform pass, so the plan
 * (per-object actions and result counts), warnings and named refusals
 * are identical; apply is all-or-nothing — any refusal returns the
 * original document untouched.
 *
 * Expansion reuses the existing engines: pattern tiles
 * (`expandPattern`, wrapped in a clipping group cut to the object's
 * own closed geometry so tiles do not spill past the shape), brush
 * strokes (`expandStrokeItem`), symbol instances
 * (`expandSymbolInstance`, nested live artwork expanded recursively)
 * and live effects (baked through `expandAppearance`, which evaluates
 * the whole appearance, so a brush stroke on an effected object also
 * becomes paths — the plan says so). Appearance stacking order is
 * preserved: items are stored top-first, result segments are emitted
 * bottom-first under a wrapper group carrying the object's opacity,
 * blend mode, visibility and layer.
 *
 * Named refusals instead of silent loss: locked/missing objects,
 * live containers (blend/envelope/repeat/compound shape/Live Paint/
 * Shaper — expand or release those first), pattern strokes and
 * rotated patterns (tile placements are unrotated), missing brush or
 * symbol definitions, rasterize/SVG-filter effects (vector evaluation
 * is the identity, so baking would drop them), effected text without
 * glyph outlines, effected placed images, group-level pattern/brush
 * appearance, and selections where nothing enabled can expand.
 * Hidden pattern/brush items stay live with a warning; hidden effects
 * on an object whose visible effects bake are dropped with a warning.
 * Dialog/menu rendering remains.
 */

export interface ExpandArtworkFields {
  pattern?: boolean | undefined;
  brush?: boolean | undefined;
  symbol?: boolean | undefined;
  liveEffect?: boolean | undefined;
}

export interface ResolvedExpandArtworkFields {
  pattern: boolean;
  brush: boolean;
  symbol: boolean;
  liveEffect: boolean;
}

export type ExpandArtworkKind = 'pattern' | 'brush' | 'symbol' | 'live-effect';

export interface ExpandArtworkPlanEntry {
  nodeId: string;
  name: string;
  /** Kinds actually expanded on this object (or its contents). */
  kinds: ExpandArtworkKind[];
  actions: string[];
  /** Top-level objects this selection entry becomes. */
  resultCount: number;
}

export interface ExpandArtworkResult {
  ok: boolean;
  /** Expanded document on apply; the original on preview/refusal. */
  document: VectorDocument;
  fields: ResolvedExpandArtworkFields;
  plan: ExpandArtworkPlanEntry[];
  /** Ids of produced top-level objects (apply only). */
  resultIds: string[];
  warnings: string[];
  errors: string[];
}

const MAX_RESULT_NODES = 10_000;
const MAX_PATTERN_PLACEMENTS = 1024;
const MAX_TRANSFORM_COPIES = 2000;
const MAX_DEPTH = 8;

type GroupNode = Extract<VectorNode, { kind: 'group' }>;
type LeafNode = Exclude<VectorNode, { kind: 'group' }>;

interface Outcome {
  nodes: VectorNode[];
  kinds: Set<ExpandArtworkKind>;
  actions: string[];
  warnings: string[];
  errors: string[];
}

const emptyOutcome = (nodes: VectorNode[]): Outcome => ({
  nodes,
  kinds: new Set(),
  actions: [],
  warnings: [],
  errors: [],
});

const countNodes = (nodes: VectorNode[]): number =>
  nodes.reduce((sum, node) => sum + 1 + (node.kind === 'group' ? countNodes(node.children) : 0), 0);

const CONTAINERS: [keyof GroupNode, string][] = [
  ['blend', 'blend'],
  ['envelope', 'envelope'],
  ['repeat', 'repeat'],
  ['compoundShape', 'compound shape'],
  ['livePaint', 'Live Paint group'],
  ['shaper', 'Shaper group'],
  ['opacityMask', 'opacity-mask group'],
];

interface Ctx {
  doc: VectorDocument;
  fields: ResolvedExpandArtworkFields;
  depth: number;
}

const visibleEffects = (node: VectorNode) =>
  (node.appearance.effects ?? []).filter((effect) => effect.visible);
const hiddenEffects = (node: VectorNode) =>
  (node.appearance.effects ?? []).filter((effect) => !effect.visible);

/** Refusals/warnings shared by every live-effect bake. */
function checkEffects(node: VectorNode, outcome: Outcome): boolean {
  let ok = true;
  for (const effect of visibleEffects(node)) {
    if (effect.kind === 'rasterize' || effect.kind === 'svg-filter') {
      outcome.errors.push(
        `"${node.name}": ${effect.kind} effect cannot expand to editable paths; ` +
          'remove it or flatten transparency instead',
      );
      ok = false;
    }
    if (effect.kind === 'transform' && effect.copies > MAX_TRANSFORM_COPIES) {
      outcome.errors.push(
        `"${node.name}": transform effect makes ${effect.copies} copies ` +
          `(limit ${MAX_TRANSFORM_COPIES}); reduce copies before expanding`,
      );
      ok = false;
    }
  }
  for (const effect of hiddenEffects(node)) {
    outcome.warnings.push(`"${node.name}": hidden ${effect.kind} effect dropped by expansion`);
  }
  return ok;
}

function wrapperGroup(
  source: VectorNode,
  name: string,
  children: VectorNode[],
  extra: Partial<GroupNode> = {},
): GroupNode {
  return {
    kind: 'group',
    id: newId('group'),
    name,
    children,
    appearance: {
      items: [],
      opacity: source.appearance.opacity,
      ...(source.appearance.blendMode !== undefined
        ? { blendMode: source.appearance.blendMode }
        : {}),
    },
    visible: source.visible,
    locked: false,
    ...(source.layerId !== undefined ? { layerId: source.layerId } : {}),
    ...extra,
  };
}

/** One visible pattern fill item -> clipped tile group. */
function expandPatternItem(
  ctx: Ctx,
  node: LeafNode,
  item: AppearanceItem,
  outcome: Outcome,
): VectorNode | null {
  if (item.paint.type !== 'pattern') return null;
  const paint = item.paint;
  if (item.kind === 'stroke') {
    outcome.errors.push(
      `"${node.name}": pattern stroke cannot expand yet (tiles clip to the fill shape, ` +
        'not the stroke outline); outline the stroke first',
    );
    return null;
  }
  if ((paint.rotation ?? 0) !== 0) {
    outcome.errors.push(
      `"${node.name}": rotated pattern (${paint.rotation}°) cannot expand yet; ` +
        'tile placements are unrotated',
    );
    return null;
  }
  const closed = nodeSubpaths(node).filter((sp) => sp.closed && sp.anchors.length > 1);
  if (closed.length === 0) {
    outcome.errors.push(
      `"${node.name}": pattern fill has no closed geometry to clip expanded tiles to`,
    );
    return null;
  }
  const placements = patternPlacements(paint, nodeBounds(node), MAX_PATTERN_PLACEMENTS + 1);
  if (placements.length > MAX_PATTERN_PLACEMENTS) {
    outcome.errors.push(
      `"${node.name}": pattern expands to more than ${MAX_PATTERN_PLACEMENTS} tiles; ` +
        'increase the tile size before expanding',
    );
    return null;
  }
  // expandPattern works on a top-level node and takes the first pattern
  // item, so hand it a clone carrying only this item.
  const solo: LeafNode = {
    ...node,
    appearance: { items: [item], opacity: 1 },
  } as LeafNode;
  const expanded = expandPattern({ ...ctx.doc, nodes: [solo] }, node.id);
  const tileGroup = expanded.nodes.find(
    (candidate): candidate is GroupNode => candidate.kind === 'group',
  );
  if (!tileGroup || tileGroup.children.length === 0) {
    outcome.errors.push(`"${node.name}": pattern produced no tile artwork to expand`);
    return null;
  }
  const tiles = expandNodes(ctx, tileGroup.children, outcome);
  const clipPath: VectorNode = {
    kind: 'path',
    id: newId('path'),
    name: 'Pattern clip',
    subpaths: closed,
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
  };
  outcome.kinds.add('pattern');
  outcome.actions.push(`pattern fill -> ${tiles.length} tile object(s) clipped to "${node.name}"`);
  return {
    kind: 'group',
    id: newId('group'),
    name: 'Expanded Pattern',
    clip: true,
    children: [
      {
        kind: 'group',
        id: newId('group'),
        name: 'Pattern tiles',
        children: tiles,
        appearance: {
          items: [],
          opacity: item.opacity,
          ...(item.blendMode !== 'normal' ? { blendMode: item.blendMode } : {}),
        },
        visible: true,
        locked: false,
      },
      clipPath,
    ],
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
  };
}

/** Pattern/brush items of one leaf, stacking order preserved. */
function expandLeafItems(ctx: Ctx, node: LeafNode, outcome: Outcome): VectorNode[] {
  const { fields } = ctx;
  const expandable = (item: AppearanceItem): ExpandArtworkKind | null => {
    if (!item.visible) return null;
    if (fields.pattern && item.paint.type === 'pattern') return 'pattern';
    if (fields.brush && item.kind === 'stroke' && item.brushId) return 'brush';
    return null;
  };
  for (const item of node.appearance.items) {
    if (item.visible) continue;
    if (fields.pattern && item.paint.type === 'pattern')
      outcome.warnings.push(`"${node.name}": hidden pattern ${item.kind} stays live`);
    if (fields.brush && item.kind === 'stroke' && item.brushId)
      outcome.warnings.push(`"${node.name}": hidden brush stroke stays live`);
  }
  if (!node.appearance.items.some((item) => expandable(item) !== null)) return [node];

  // Items are top-first; emit segments bottom-first. Plain items
  // accumulate into residual copies of the object between segments.
  const segments: VectorNode[] = [];
  let plain: AppearanceItem[] = [];
  const flushPlain = (): void => {
    if (plain.length === 0) return;
    segments.push({
      ...node,
      id: newId(node.kind),
      appearance: { ...node.appearance, items: plain, opacity: 1, effects: undefined },
    } as LeafNode);
    plain = [];
  };
  for (const item of [...node.appearance.items].reverse()) {
    const kind = expandable(item);
    if (kind === null) {
      plain.unshift(item);
      continue;
    }
    flushPlain();
    if (kind === 'pattern') {
      const group = expandPatternItem(ctx, node, item, outcome);
      if (group) segments.push(group);
      continue;
    }
    const brush = ctx.doc.brushes.find((candidate) => candidate.id === item.brushId);
    if (!brush) {
      outcome.errors.push(
        `"${node.name}": brush stroke references missing brush "${item.brushId}"`,
      );
      continue;
    }
    const expanded = expandStrokeItem(ctx.doc, node, item);
    if (!expanded || expanded.length === 0) {
      outcome.errors.push(
        `"${node.name}": ${brush.kind} brush "${brush.name}" produced no artwork to expand`,
      );
      continue;
    }
    outcome.kinds.add('brush');
    outcome.actions.push(`${brush.kind} brush "${brush.name}" stroke -> editable path(s)`);
    segments.push(...expandNodes(ctx, expanded, outcome));
  }
  flushPlain();
  if (outcome.errors.length > 0) return [node];
  return [wrapperGroup(node, node.name, segments)];
}

/** Bake visible live effects on one leaf, then expand what remains. */
function expandLeaf(ctx: Ctx, node: LeafNode, outcome: Outcome): VectorNode[] {
  if (ctx.fields.liveEffect && visibleEffects(node).length > 0) {
    if (node.kind === 'image') {
      outcome.errors.push(
        `"${node.name}": live effects on placed images cannot expand to editable paths; ` +
          'flatten transparency instead',
      );
      return [node];
    }
    if (node.kind === 'text' && !(node.glyphSubpaths && node.glyphSubpaths.length > 0)) {
      outcome.errors.push(
        `"${node.name}": text has no glyph outlines to bake effects into; ` +
          'create outlines first',
      );
      return [node];
    }
    if (!checkEffects(node, outcome)) return [node];
    for (const item of node.appearance.items) {
      if (!item.visible)
        outcome.warnings.push(`"${node.name}": hidden ${item.kind} dropped when effects bake`);
    }
    const baked = expandAppearance({ ...ctx.doc, nodes: [node] }, [node.id]).nodes;
    if (baked.length === 0) {
      outcome.errors.push(`"${node.name}": live effects produced no artwork to expand`);
      return [node];
    }
    outcome.kinds.add('live-effect');
    outcome.actions.push(
      `live effect(s) ${visibleEffects(node)
        .map((effect) => effect.kind)
        .join(', ')} baked to editable paths` +
        (node.appearance.items.some((item) => item.brushId)
          ? ' (brush stroke baked with the appearance)'
          : ''),
    );
    const children = baked.flatMap((child) =>
      child.kind === 'group'
        ? expandNodes(ctx, child.children, outcome)
        : expandLeafItems(ctx, child, outcome),
    );
    return [wrapperGroup(node, node.name, children)];
  }
  return expandLeafItems(ctx, node, outcome);
}

function expandSymbol(
  ctx: Ctx,
  node: Extract<VectorNode, { kind: 'symbol' }>,
  outcome: Outcome,
): VectorNode[] {
  if (!ctx.fields.symbol) {
    // Effects on the instance can still bake around the live instance.
    if (ctx.fields.liveEffect && visibleEffects(node).length > 0) {
      if (!checkEffects(node, outcome)) return [node];
      const group = wrapperGroup(node, node.name, [node]);
      group.appearance = {
        ...group.appearance,
        opacity: 1,
        effects: node.appearance.effects,
      };
      const baked = expandAppearance({ ...ctx.doc, nodes: [group] }, [group.id]).nodes;
      outcome.kinds.add('live-effect');
      outcome.actions.push('live effect(s) on symbol instance baked; instance stays live');
      return baked;
    }
    return [node];
  }
  const symbol = ctx.doc.symbols.find((candidate) => candidate.id === node.symbolId);
  if (!symbol) {
    outcome.errors.push(
      `"${node.name}": symbol instance references missing symbol "${node.symbolId}"`,
    );
    return [node];
  }
  const children = expandNodes(ctx, expandSymbolInstance(ctx.doc, node), outcome);
  if (children.length === 0) {
    outcome.errors.push(`"${node.name}": symbol "${symbol.name}" contains no artwork to expand`);
    return [node];
  }
  outcome.kinds.add('symbol');
  outcome.actions.push(`symbol "${symbol.name}" instance -> ${children.length} editable object(s)`);
  const group = wrapperGroup(node, node.name, children);
  // Instance appearance items paint over the contents; keep them on the
  // wrapper instead of dropping them with the link.
  if (node.appearance.items.length > 0) group.appearance.items = node.appearance.items;
  if (visibleEffects(node).length > 0 || hiddenEffects(node).length > 0) {
    if (ctx.fields.liveEffect && visibleEffects(node).length > 0) {
      if (!checkEffects(node, outcome)) return [node];
      group.appearance = { ...group.appearance, effects: node.appearance.effects };
      const baked = expandAppearance({ ...ctx.doc, nodes: [group] }, [group.id]).nodes;
      outcome.kinds.add('live-effect');
      outcome.actions.push('live effect(s) on symbol instance baked to editable paths');
      return baked;
    }
    group.appearance = { ...group.appearance, effects: node.appearance.effects };
    outcome.warnings.push(`"${node.name}": live effect(s) stay live on the expanded group`);
  }
  return [group];
}

function expandGroup(ctx: Ctx, node: GroupNode, outcome: Outcome): VectorNode[] {
  const container = CONTAINERS.find(([key]) => node[key])?.[1];
  if (container) {
    outcome.errors.push(
      `"${node.name}" is a ${container}; expand or release it before expanding its artwork`,
    );
    return [node];
  }
  for (const item of node.appearance.items) {
    if (!item.visible) continue;
    if (ctx.fields.pattern && item.paint.type === 'pattern')
      outcome.errors.push(
        `"${node.name}": pattern appearance on a group cannot expand; target the contents instead`,
      );
    if (ctx.fields.brush && item.kind === 'stroke' && item.brushId)
      outcome.errors.push(
        `"${node.name}": brush appearance on a group cannot expand; target the contents instead`,
      );
  }
  if (outcome.errors.length > 0) return [node];

  if (ctx.fields.liveEffect && visibleEffects(node).length > 0) {
    if (!checkEffects(node, outcome)) return [node];
    const baked = expandAppearance({ ...ctx.doc, nodes: [node] }, [node.id]).nodes;
    outcome.kinds.add('live-effect');
    outcome.actions.push(
      `group live effect(s) ${visibleEffects(node)
        .map((effect) => effect.kind)
        .join(', ')} baked to editable paths`,
    );
    const children = baked.flatMap((child) =>
      child.kind === 'group' ? expandNodes(ctx, child.children, outcome) : [child],
    );
    return [wrapperGroup(node, node.name, children)];
  }

  const children = expandNodes(ctx, node.children, outcome);
  const rest: GroupNode = { ...node, children };
  delete rest.symbolSet;
  return [rest];
}

/** Does this subtree hold artwork an enabled kind would expand?
 * Locked/plain contents of a selected group are left alone, not
 * refused, when they hold nothing expandable. */
function hasLiveArtwork(ctx: Ctx, node: VectorNode): boolean {
  const { fields } = ctx;
  if (fields.liveEffect && visibleEffects(node).length > 0) return true;
  if (node.kind === 'symbol') return fields.symbol;
  if (
    node.appearance.items.some(
      (item) =>
        item.visible &&
        ((fields.pattern && item.paint.type === 'pattern') ||
          (fields.brush && item.kind === 'stroke' && item.brushId)),
    )
  )
    return true;
  return node.kind === 'group' && node.children.some((child) => hasLiveArtwork(ctx, child));
}

/** Expand one node (selected, or reached through a selected group /
 * expanded symbol, brush or pattern artwork). */
function expandNode(ctx: Ctx, node: VectorNode, outcome: Outcome): VectorNode[] {
  if (!hasLiveArtwork(ctx, node)) return [node];
  if (ctx.depth > MAX_DEPTH) {
    outcome.errors.push(
      `"${node.name}": live artwork nested deeper than ${MAX_DEPTH} levels (recursive symbol/brush/pattern?)`,
    );
    return [node];
  }
  if (node.locked) {
    outcome.errors.push(`"${node.name}" is locked`);
    return [node];
  }
  const childCtx = { ...ctx, depth: ctx.depth + 1 };
  if (node.kind === 'group') return expandGroup(childCtx, node, outcome);
  if (node.kind === 'symbol') return expandSymbol(childCtx, node, outcome);
  return expandLeaf(childCtx, node, outcome);
}

function expandNodes(ctx: Ctx, nodes: VectorNode[], outcome: Outcome): VectorNode[] {
  return nodes.flatMap((node) => expandNode(ctx, node, outcome));
}

function run(
  doc: VectorDocument,
  nodeIds: string[],
  fields: ExpandArtworkFields,
  apply: boolean,
): ExpandArtworkResult {
  const resolved: ResolvedExpandArtworkFields = {
    pattern: fields.pattern ?? true,
    brush: fields.brush ?? true,
    symbol: fields.symbol ?? true,
    liveEffect: fields.liveEffect ?? true,
  };
  const warnings: string[] = [];
  const errors: string[] = [];
  const plan: ExpandArtworkPlanEntry[] = [];
  if (!resolved.pattern && !resolved.brush && !resolved.symbol && !resolved.liveEffect)
    errors.push('nothing to expand: pattern, brush, symbol and live effect are all switched off');

  const selected = new Set<string>();
  for (const id of nodeIds) {
    if (selected.has(id)) warnings.push(`duplicate selection id "${id}" ignored`);
    selected.add(id);
  }
  if (selected.size === 0) errors.push('nothing selected to expand');

  const found = new Set<string>();
  const resultIds: string[] = [];
  const ctx: Ctx = { doc, fields: resolved, depth: 0 };

  const walk = (nodes: VectorNode[], coveredBy: string | null): VectorNode[] =>
    nodes.flatMap((node) => {
      const isSelected = selected.has(node.id);
      if (isSelected) found.add(node.id);
      if (!isSelected || coveredBy !== null) {
        if (isSelected && coveredBy !== null)
          warnings.push(`"${node.name}" is already covered by its selected group`);
        if (node.kind === 'group') return [{ ...node, children: walk(node.children, coveredBy) }];
        return [node];
      }
      const outcome = emptyOutcome([node]);
      const expanded = expandNode(ctx, node, outcome);
      warnings.push(...outcome.warnings);
      errors.push(...outcome.errors);
      plan.push({
        nodeId: node.id,
        name: node.name,
        kinds: [...outcome.kinds],
        actions: outcome.actions,
        resultCount: expanded.length,
      });
      if (countNodes(expanded) > MAX_RESULT_NODES)
        errors.push(
          `"${node.name}" expands to more than ${MAX_RESULT_NODES} objects; expand it in parts`,
        );
      for (const produced of expanded) resultIds.push(produced.id);
      // Selected descendants are covered by this entry.
      const markCovered = (children: VectorNode[]): void => {
        for (const child of children) {
          if (selected.has(child.id)) {
            found.add(child.id);
            warnings.push(`"${child.name}" is already covered by its selected group`);
          }
          if (child.kind === 'group') markCovered(child.children);
        }
      };
      if (node.kind === 'group') markCovered(node.children);
      return expanded;
    });

  const nodes = errors.length === 0 ? walk(doc.nodes, null) : doc.nodes;
  for (const id of selected) {
    if (!found.has(id)) errors.push(`no object with id "${id}"`);
  }
  if (errors.length === 0 && plan.every((entry) => entry.kinds.length === 0)) {
    const enabled = [
      resolved.pattern ? 'pattern fill' : null,
      resolved.brush ? 'brush stroke' : null,
      resolved.symbol ? 'symbol instance' : null,
      resolved.liveEffect ? 'live effect' : null,
    ]
      .filter(Boolean)
      .join(', ');
    errors.push(`nothing to expand: the selection has no ${enabled}`);
  }

  const ok = errors.length === 0;
  return {
    ok,
    document: ok && apply ? { ...doc, nodes } : doc,
    fields: resolved,
    plan,
    resultIds: ok && apply ? resultIds : [],
    warnings,
    errors,
  };
}

/** Preview: plan, warnings and refusals without touching the document. */
export function expandArtworkPlan(
  doc: VectorDocument,
  nodeIds: string[],
  fields: ExpandArtworkFields = {},
): ExpandArtworkResult {
  return run(doc, nodeIds, fields, false);
}

/** Apply: all-or-nothing; any refusal returns the original document. */
export function expandArtwork(
  doc: VectorDocument,
  nodeIds: string[],
  fields: ExpandArtworkFields = {},
): ExpandArtworkResult {
  return run(doc, nodeIds, fields, true);
}
