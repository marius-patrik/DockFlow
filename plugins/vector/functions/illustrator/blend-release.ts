/**
 * Blend Release engine (parity §6/§14, PLAN row 40): Object > Blend >
 * Release. Pure, shared client/server; menu wiring remains (the menu
 * still carries an inline first-selected-only release).
 *
 * Release removes the blend container and returns its source objects
 * as plain artwork at the container's exact stacking position, ids,
 * order and appearance untouched. A custom spine was consumed when it
 * replaced the straight centre line, so release restores it as an
 * editable stroked path after the sources instead of dropping it.
 * Non-trivial container appearance (opacity/items/effects) is kept by
 * wrapping the released artwork in a plain group; a plain container
 * releases unwrapped. All-or-nothing: every refusal is named and the
 * document is returned untouched.
 */

import {
  type Appearance,
  newId,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from './model';

type GroupNode = Extract<VectorNode, { kind: 'group' }>;

export interface BlendReleaseAvailability {
  enabled: boolean;
  /** Menu label, e.g. `Release Blend` / `Release 2 Blends`. */
  label: string;
  /** Named reason the command is disabled; null when enabled. */
  reason: string | null;
  blendIds: string[];
  /** Source objects that would return as plain artwork. */
  sourceCount: number;
  /** Custom spines that would be restored as editable paths. */
  spineCount: number;
}

export interface BlendReleaseResult {
  document: VectorDocument;
  /** Blend container ids released; empty on refusal. */
  releasedIds: string[];
  /** Source object ids returned, in document order. */
  restoredIds: string[];
  /** Restored custom-spine path ids, in document order. */
  spineIds: string[];
  /** Plain wrapper group ids kept for container appearance. */
  wrapperIds: string[];
  refusal: string | null;
}

interface Located {
  node: VectorNode;
  /** Ancestor groups, outermost first. */
  ancestors: GroupNode[];
}

function locate(nodes: VectorNode[], ancestors: GroupNode[], out: Map<string, Located>): void {
  for (const node of nodes) {
    if (!out.has(node.id)) out.set(node.id, { node, ancestors });
    if (node.kind === 'group') locate(node.children, [...ancestors, node], out);
  }
}

const isBlend = (node: VectorNode): node is GroupNode =>
  node.kind === 'group' && node.blend !== undefined;

const hasCustomSpine = (node: GroupNode): boolean => (node.blend?.spine?.length ?? 0) > 0;

/** Other live-container roles a release would silently drop. */
function otherContainerRole(node: GroupNode): string | null {
  if (node.envelope) return 'envelope';
  if (node.repeat) return 'repeat';
  if (node.livePaint) return 'Live Paint group';
  if (node.shaper) return 'Shaper group';
  if (node.compoundShape) return 'compound shape';
  if (node.symbolSet) return 'symbol set';
  if (node.clip) return 'clipping group';
  if (node.opacityMask) return 'opacity mask';
  return null;
}

/** First named refusal for a release request, or null when releasable. */
function refusalFor(doc: VectorDocument, ids: string[]): string | null {
  if (ids.length === 0) return 'Select a blend to release.';
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) return `Blend "${id}" was requested twice.`;
    seen.add(id);
  }
  const located = new Map<string, Located>();
  locate(doc.nodes, [], located);
  for (const id of ids) {
    const found = located.get(id);
    if (!found) return `Object "${id}" no longer exists.`;
    const { node, ancestors } = found;
    if (!isBlend(node)) return `"${node.name}" is not a blend.`;
    if (node.locked) return `Blend "${node.name}" is locked.`;
    const lockedAncestor = ancestors.find((ancestor) => ancestor.locked);
    if (lockedAncestor)
      return `Blend "${node.name}" is inside locked group "${lockedAncestor.name}".`;
    const role = otherContainerRole(node);
    if (role) return `Blend "${node.name}" is also a ${role}; release that first.`;
    if (node.children.length < 2)
      return `Blend "${node.name}" has ${node.children.length} source object(s); a blend needs two.`;
    const nested = ancestors.find((ancestor) => seen.has(ancestor.id));
    if (nested)
      return `Blend "${node.name}" is inside requested blend "${nested.name}"; release them one level at a time.`;
  }
  return null;
}

/** Menu/command state for Object > Blend > Release. */
export function blendReleaseAvailability(
  doc: VectorDocument,
  ids: string[],
): BlendReleaseAvailability {
  const unique = [...new Set(ids)];
  const located = new Map<string, Located>();
  locate(doc.nodes, [], located);
  const blends = unique
    .map((id) => located.get(id)?.node)
    .filter((node): node is GroupNode => node !== undefined && isBlend(node));
  const reason = refusalFor(doc, unique);
  return {
    enabled: reason === null,
    label: blends.length > 1 ? `Release ${blends.length} Blends` : 'Release Blend',
    reason,
    blendIds: blends.map((node) => node.id),
    sourceCount: blends.reduce((sum, node) => sum + node.children.length, 0),
    spineCount: blends.filter(hasCustomSpine).length,
  };
}

const appearanceIsTrivial = (appearance: Appearance): boolean =>
  appearance.opacity === 1 &&
  appearance.items.length === 0 &&
  (appearance.effects?.length ?? 0) === 0 &&
  !appearance.isolateBlending &&
  !appearance.knockoutGroup &&
  !appearance.knockout &&
  (appearance.blendMode === undefined || appearance.blendMode === 'normal') &&
  appearance.graphicStyleId === undefined &&
  (appearance.stackOrder?.length ?? 0) === 0;

function spinePath(node: GroupNode): VectorNode {
  return {
    kind: 'path',
    id: newId('blend-spine'),
    name: 'Blend spine',
    subpaths: structuredClone(node.blend?.spine ?? []),
    appearance: { items: [strokeItem(solidPaint('#1c1c1e'))], opacity: 1 },
    visible: node.visible,
    locked: false,
    ...(node.layerId ? { layerId: node.layerId } : {}),
  };
}

/**
 * Release every requested blend (top-level or nested) in one
 * all-or-nothing step. Sources keep their ids and stacking slot; a
 * custom spine returns as an editable path directly after them.
 */
export function releaseBlend(doc: VectorDocument, ids: string[]): BlendReleaseResult {
  const refusal = refusalFor(doc, ids);
  if (refusal) {
    return {
      document: doc,
      releasedIds: [],
      restoredIds: [],
      spineIds: [],
      wrapperIds: [],
      refusal,
    };
  }
  const wanted = new Set(ids);
  const restoredIds: string[] = [];
  const spineIds: string[] = [];
  const wrapperIds: string[] = [];

  const releaseNodes = (nodes: VectorNode[]): VectorNode[] =>
    nodes.flatMap((node) => {
      if (node.kind !== 'group') return [node];
      if (!wanted.has(node.id) || !isBlend(node)) {
        return [{ ...node, children: releaseNodes(node.children) }];
      }
      const sources = node.children.map((child) =>
        node.layerId && !('layerId' in child && child.layerId)
          ? { ...child, layerId: node.layerId }
          : child,
      ) as VectorNode[];
      restoredIds.push(...sources.map((child) => child.id));
      const released = [...sources];
      if (hasCustomSpine(node)) {
        const spine = spinePath(node);
        spineIds.push(spine.id);
        released.push(spine);
      }
      if (appearanceIsTrivial(node.appearance) && node.visible) return released;
      const wrapper: GroupNode = {
        kind: 'group',
        id: newId('group'),
        name: `${node.name} (released)`,
        children: released,
        appearance: node.appearance,
        visible: node.visible,
        locked: false,
        ...(node.layerId ? { layerId: node.layerId } : {}),
      };
      wrapperIds.push(wrapper.id);
      return [wrapper];
    });

  return {
    document: { ...doc, nodes: releaseNodes(doc.nodes) },
    releasedIds: [...ids],
    restoredIds,
    spineIds,
    wrapperIds,
    refusal: null,
  };
}
