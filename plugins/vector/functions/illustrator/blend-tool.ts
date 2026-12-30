/**
 * Blend tool (W) click engine (parity §14, PLAN row 40): Illustrator
 * makes a blend by clicking two objects, or two anchor points to set
 * which anchor on each source the intermediates morph from (anchor
 * correspondence). This module owns that two-click resolution — pending
 * first click, validation of the clicked anchor against the document,
 * named refusals (same object twice, locked/hidden source, anchor on an
 * open path), and re-setting correspondence on an existing blend. The
 * correspondence lands on `BlendSpec.anchorStart` and evaluation
 * (`blendIntermediate`) rotates each clicked subpath to start there.
 * Pure, shared client/server; canvas hit-testing supplies the clicks.
 */

import {
  defaultBlend,
  makeBlend,
} from './containers';
import {
  type BlendSpec,
  nodeSubpaths,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
export interface BlendAnchorRef {
  subpath: number;
  anchor: number;
}

export interface BlendToolClick {
  nodeId: string;
  /** Anchor the pointer hit, or null/omitted for an object-level click. */
  anchor?: BlendAnchorRef | null | undefined;
}

export type BlendCorrespondence = NonNullable<BlendSpec['anchorStart']>;

export type BlendToolResolution =
  | { ok: true; state: 'awaiting-second'; pending: BlendToolClick }
  | {
      ok: true;
      state: 'made';
      document: VectorDocument;
      blendId: string;
      correspondence: BlendCorrespondence | null;
    }
  | { ok: false; refusal: string; pending: BlendToolClick | null };

export interface BlendAnchorHandle {
  subpath: number;
  anchor: number;
  point: Vec;
  /** Only closed-subpath anchors can carry correspondence. */
  correspondence: boolean;
}

/** Anchor handles a canvas overlay draws while the Blend tool is armed. */
export function blendAnchorHandles(doc: VectorDocument, nodeId: string): BlendAnchorHandle[] {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) return [];
  return nodeSubpaths(node).flatMap((subpath, subpathIndex) =>
    subpath.anchors.map((anchor, anchorIndex) => ({
      subpath: subpathIndex,
      anchor: anchorIndex,
      point: anchor.point,
      correspondence: subpath.closed && subpath.anchors.length >= 2,
    })),
  );
}

const validateClick = (
  doc: VectorDocument,
  click: BlendToolClick,
): { node: VectorNode } | { refusal: string } => {
  const node = doc.nodes.find((n) => n.id === click.nodeId);
  if (!node) return { refusal: `blend tool: no object "${click.nodeId}" to click` };
  if (!node.visible) return { refusal: `blend tool: "${node.name}" is hidden` };
  if (node.locked) return { refusal: `blend tool: "${node.name}" is locked` };
  if (click.anchor) {
    const subpath = nodeSubpaths(node)[click.anchor.subpath];
    if (!subpath?.anchors[click.anchor.anchor])
      return {
        refusal: `blend tool: "${node.name}" has no anchor ${click.anchor.anchor} on subpath ${click.anchor.subpath}`,
      };
    if (!subpath.closed || subpath.anchors.length < 2)
      return {
        refusal: `blend tool: anchor correspondence needs a closed path; click the object "${node.name}" instead`,
      };
  }
  return { node };
};

/**
 * Resolve one Blend-tool click. With no pending click the first valid
 * click arms the tool; the second click on a different object makes the
 * blend. Clicking an anchor on either side sets correspondence (the
 * other side defaults to its first anchor); object-only clicks keep the
 * default start points. A refusal keeps the pending click armed.
 */
export type BlendToolSpec = {
  [K in 'spacing' | 'steps' | 'distance' | 'orientation']?: BlendSpec[K] | undefined;
};

export function resolveBlendToolClick(
  doc: VectorDocument,
  pending: BlendToolClick | null,
  click: BlendToolClick,
  spec?: BlendToolSpec,
): BlendToolResolution {
  const checked = validateClick(doc, click);
  if ('refusal' in checked) return { ok: false, refusal: checked.refusal, pending };
  if (!pending) return { ok: true, state: 'awaiting-second', pending: click };
  if (pending.nodeId === click.nodeId)
    return {
      ok: false,
      refusal: 'blend tool: click a second object; the first object is already armed',
      pending,
    };
  const firstChecked = validateClick(doc, pending);
  if ('refusal' in firstChecked) return { ok: false, refusal: firstChecked.refusal, pending: null };
  // makeBlend keeps document order for the two sources, so correspondence
  // sides follow that order rather than click order.
  const pendingFirst =
    doc.nodes.findIndex((n) => n.id === pending.nodeId) <
    doc.nodes.findIndex((n) => n.id === click.nodeId);
  const correspondence: BlendCorrespondence | null =
    pending.anchor || click.anchor
      ? pendingFirst
        ? {
            first: pending.anchor ?? { subpath: 0, anchor: 0 },
            second: click.anchor ?? { subpath: 0, anchor: 0 },
          }
        : {
            first: click.anchor ?? { subpath: 0, anchor: 0 },
            second: pending.anchor ?? { subpath: 0, anchor: 0 },
          }
      : null;
  const defaults = defaultBlend();
  const blendSpec: BlendSpec = {
    spacing: spec?.spacing ?? defaults.spacing,
    steps: spec?.steps ?? defaults.steps,
    distance: spec?.distance ?? defaults.distance,
    orientation: spec?.orientation ?? defaults.orientation,
    ...(correspondence ? { anchorStart: correspondence } : {}),
  };
  const document = makeBlend(doc, [pending.nodeId, click.nodeId], blendSpec);
  const blend = document.nodes.find(
    (n) =>
      n.kind === 'group' &&
      n.blend &&
      n.children.some((child) => child.id === pending.nodeId) &&
      n.children.some((child) => child.id === click.nodeId),
  );
  if (!blend) return { ok: false, refusal: 'blend tool: blend could not be made', pending };
  return { ok: true, state: 'made', document, blendId: blend.id, correspondence };
}

/**
 * Re-set (or clear, with null) anchor correspondence on an existing
 * blend, validating each anchor against its source object. Returns the
 * document unchanged with a named refusal when validation fails.
 */
export function setBlendCorrespondence(
  doc: VectorDocument,
  blendId: string,
  correspondence: BlendCorrespondence | null,
): { ok: true; document: VectorDocument } | { ok: false; refusal: string } {
  const blend = doc.nodes.find((n) => n.id === blendId);
  if (blend?.kind !== 'group' || !blend.blend)
    return { ok: false, refusal: `blend tool: no blend "${blendId}"` };
  if (correspondence) {
    const sides: [BlendAnchorRef, VectorNode | undefined][] = [
      [correspondence.first, blend.children[0]],
      [correspondence.second, blend.children[1]],
    ];
    for (const [ref, source] of sides) {
      if (!source) return { ok: false, refusal: 'blend tool: blend is missing a source object' };
      const subpath = nodeSubpaths(source)[ref.subpath];
      if (!subpath?.closed || !subpath.anchors[ref.anchor])
        return {
          ok: false,
          refusal: `blend tool: "${source.name}" has no closed-path anchor ${ref.anchor} on subpath ${ref.subpath}`,
        };
    }
  }
  return {
    ok: true,
    document: {
      ...doc,
      nodes: doc.nodes.map((node) =>
        node.id === blendId && node.kind === 'group' && node.blend
          ? {
              ...node,
              blend: { ...node.blend, anchorStart: correspondence ?? undefined },
            }
          : node,
      ),
    },
  };
}
