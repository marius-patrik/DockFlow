import type {
  VectorDocument,
  VectorNode,
} from './model';
/**
 * Object > Arrange for a multi-object selection (parity §13).
 *
 * The single-object `arrangeNode` in `structure.ts` only ever moved
 * `selection[0]`, so arranging a selection silently left every other
 * selected object behind. This engine arranges the whole selection as
 * Illustrator does:
 *
 * - front/back: the selected objects move as a block to the top/bottom
 *   of the stacking order, preserving their relative order (and the
 *   relative order of everything unselected).
 * - forward/backward: each selected object steps one place, so a
 *   contiguous selected block swaps with the single unselected object
 *   next to it instead of leapfrogging object by object.
 *
 * Stacking order is `doc.nodes` order (later = in front), matching
 * `arrangeNode`. Only top-level nodes arrange here; ids that are not
 * top-level (unknown, or nested inside a group) are reported in
 * `unknownIds`, never silently dropped. Locked selected objects are
 * refused by name in `lockedIds` and stay put while the rest move.
 * A no-op (empty/unknown-only selection, or already at the limit)
 * returns the original document reference.
 */

export type ArrangeDirection = 'front' | 'forward' | 'backward' | 'back';

export interface ArrangeSelectionResult {
  document: VectorDocument;
  /** Selected ids whose stacking index changed, in new stacking order. */
  movedIds: string[];
  /** Selected ids that were already at the limit, in stacking order. */
  unchangedIds: string[];
  /** Input ids with no top-level node, deduped, in input order. */
  unknownIds: string[];
  /** Selected ids refused because the object is locked, in stacking order. */
  lockedIds: string[];
}

function partitionSelection(
  doc: VectorDocument,
  nodeIds: string[],
): { selected: Set<string>; unknownIds: string[]; lockedIds: string[] } {
  const byId = new Map(doc.nodes.map((node) => [node.id, node]));
  const selected = new Set<string>();
  const unknownIds: string[] = [];
  const seenUnknown = new Set<string>();
  for (const id of nodeIds) {
    if (byId.has(id)) {
      selected.add(id);
    } else if (!seenUnknown.has(id)) {
      seenUnknown.add(id);
      unknownIds.push(id);
    }
  }
  const lockedIds = doc.nodes
    .filter((node) => selected.has(node.id) && node.locked)
    .map((node) => node.id);
  for (const id of lockedIds) selected.delete(id);
  return { selected, unknownIds, lockedIds };
}

function reorderedNodes(
  nodes: VectorNode[],
  selected: Set<string>,
  direction: ArrangeDirection,
): VectorNode[] {
  if (direction === 'front' || direction === 'back') {
    const picked = nodes.filter((node) => selected.has(node.id));
    const rest = nodes.filter((node) => !selected.has(node.id));
    return direction === 'front' ? [...rest, ...picked] : [...picked, ...rest];
  }
  const next = [...nodes];
  if (direction === 'forward') {
    // Scan front-to-back so a contiguous block swaps with the one
    // unselected object ahead of it, not with each other.
    for (let i = next.length - 2; i >= 0; i--) {
      const node = next[i];
      const ahead = next[i + 1];
      if (node && ahead && selected.has(node.id) && !selected.has(ahead.id)) {
        next[i] = ahead;
        next[i + 1] = node;
      }
    }
  } else {
    for (let i = 1; i < next.length; i++) {
      const node = next[i];
      const behind = next[i - 1];
      if (node && behind && selected.has(node.id) && !selected.has(behind.id)) {
        next[i] = behind;
        next[i - 1] = node;
      }
    }
  }
  return next;
}

export function arrangeSelection(
  doc: VectorDocument,
  nodeIds: string[],
  direction: ArrangeDirection,
): ArrangeSelectionResult {
  const { selected, unknownIds, lockedIds } = partitionSelection(doc, nodeIds);
  if (selected.size === 0) {
    return { document: doc, movedIds: [], unchangedIds: [], unknownIds, lockedIds };
  }
  const before = new Map(doc.nodes.map((node, index) => [node.id, index]));
  const nodes = reorderedNodes(doc.nodes, selected, direction);
  const movedIds: string[] = [];
  const unchangedIds: string[] = [];
  nodes.forEach((node, index) => {
    if (!selected.has(node.id)) return;
    if (before.get(node.id) === index) unchangedIds.push(node.id);
    else movedIds.push(node.id);
  });
  if (movedIds.length === 0) {
    return { document: doc, movedIds, unchangedIds, unknownIds, lockedIds };
  }
  return {
    document: { ...structuredClone(doc), nodes: structuredClone(nodes) },
    movedIds,
    unchangedIds,
    unknownIds,
    lockedIds,
  };
}

export interface ArrangeAvailability {
  front: boolean;
  forward: boolean;
  backward: boolean;
  back: boolean;
  /** Top-level, unlocked selected objects the commands would act on. */
  selectedCount: number;
  unknownIds: string[];
  lockedIds: string[];
}

/**
 * Which Arrange commands would change anything for this selection —
 * menu/panel enablement from the same engine, so a command is never
 * offered when it would be a silent no-op.
 */
export function arrangeAvailability(doc: VectorDocument, nodeIds: string[]): ArrangeAvailability {
  const { selected, unknownIds, lockedIds } = partitionSelection(doc, nodeIds);
  const changes = (direction: ArrangeDirection): boolean =>
    selected.size > 0 &&
    reorderedNodes(doc.nodes, selected, direction).some(
      (node, index) => node.id !== doc.nodes[index]?.id,
    );
  return {
    front: changes('front'),
    forward: changes('forward'),
    backward: changes('backward'),
    back: changes('back'),
    selectedCount: selected.size,
    unknownIds,
    lockedIds,
  };
}
