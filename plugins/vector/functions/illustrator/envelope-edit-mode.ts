/**
 * Envelope Distort edit-contents vs edit-envelope toggle (parity §14,
 * PLAN row 40): Illustrator lets you edit either the artwork inside an
 * envelope or the envelope itself, never both at once. This pure engine
 * owns that session state and enforces it: a contents edit is refused
 * in envelope mode and an envelope-spec edit is refused in contents
 * mode, so canvas/panel wiring cannot silently mutate the wrong side.
 * The mode is session state (not persisted on the document), matching
 * Illustrator; exiting restores selection to the envelope group.
 */

import type {
  EnvelopeSpec,
  VectorDocument,
  VectorNode,
} from './model';
export type EnvelopeEditMode = 'contents' | 'envelope';

export interface EnvelopeEditState {
  groupId: string;
  mode: EnvelopeEditMode;
}

export type EnvelopeEditRefusal =
  | 'not-found'
  | 'not-envelope'
  | 'locked'
  | 'empty-contents'
  | 'missing-top-object'
  | 'wrong-mode'
  | 'not-a-child'
  | 'invalid-spec';

export interface EnvelopeEditTarget {
  state: EnvelopeEditState | null;
  refusal: EnvelopeEditRefusal | null;
  /** Child ids editable in this mode (contents mode only). */
  editableChildIds: string[];
  /** Envelope spec fields editable in this mode (envelope mode only). */
  editableSpecFields: (keyof EnvelopeSpec)[];
}

type GroupNode = Extract<VectorNode, { kind: 'group' }>;

function findEnvelope(
  doc: VectorDocument,
  groupId: string,
): { group: GroupNode; spec: EnvelopeSpec } | { refusal: EnvelopeEditRefusal } {
  const node = doc.nodes.find((n) => n.id === groupId);
  if (!node) return { refusal: 'not-found' };
  if (node.kind !== 'group' || !node.envelope) return { refusal: 'not-envelope' };
  if (node.locked) return { refusal: 'locked' };
  if (node.children.length === 0) return { refusal: 'empty-contents' };
  return { group: node, spec: node.envelope };
}

/** Spec fields the envelope side may edit, per envelope kind. */
export function envelopeSpecFields(spec: EnvelopeSpec): (keyof EnvelopeSpec)[] {
  const options: (keyof EnvelopeSpec)[] = [
    'fidelity',
    'preserveShape',
    'distortAppearance',
    'distortPattern',
    'distortGradient',
  ];
  switch (spec.mode) {
    case 'warp':
      return ['style', 'bend', 'horizontal', 'vertical', ...options];
    case 'mesh':
      return ['rows', 'columns', 'meshPoints', ...options];
    case 'top-object':
      return ['topSubpaths', ...options];
  }
}

/**
 * Enter (or switch) edit mode for an envelope group. Defaults to
 * contents, as Illustrator does on double-click. A top-object envelope
 * whose snapshot is missing cannot enter envelope mode (nothing to
 * edit) but its contents stay editable.
 */
export function enterEnvelopeEdit(
  doc: VectorDocument,
  groupId: string,
  mode: EnvelopeEditMode = 'contents',
): EnvelopeEditTarget {
  const found = findEnvelope(doc, groupId);
  if ('refusal' in found)
    return { state: null, refusal: found.refusal, editableChildIds: [], editableSpecFields: [] };
  if (mode === 'envelope' && found.spec.mode === 'top-object' && !found.spec.topSubpaths?.length)
    return {
      state: null,
      refusal: 'missing-top-object',
      editableChildIds: [],
      editableSpecFields: [],
    };
  return {
    state: { groupId, mode },
    refusal: null,
    editableChildIds: mode === 'contents' ? found.group.children.map((c) => c.id) : [],
    editableSpecFields: mode === 'envelope' ? envelopeSpecFields(found.spec) : [],
  };
}

/** Flip contents <-> envelope, re-validating against the document. */
export function toggleEnvelopeEdit(
  doc: VectorDocument,
  state: EnvelopeEditState,
): EnvelopeEditTarget {
  return enterEnvelopeEdit(doc, state.groupId, state.mode === 'contents' ? 'envelope' : 'contents');
}

/** Exit edit mode; selection returns to the envelope group itself. */
export function exitEnvelopeEdit(state: EnvelopeEditState): { selectionIds: string[] } {
  return { selectionIds: [state.groupId] };
}

export interface EnvelopeEditResult {
  document: VectorDocument;
  refusal: EnvelopeEditRefusal | null;
}

const refused = (doc: VectorDocument, refusal: EnvelopeEditRefusal): EnvelopeEditResult => ({
  document: doc,
  refusal,
});

/**
 * Replace one contents child. Only in contents mode, only a direct
 * child, and the replacement must keep the child's id so selection and
 * references survive; the envelope spec is untouched.
 */
export function editEnvelopeContents(
  doc: VectorDocument,
  state: EnvelopeEditState,
  replacement: VectorNode,
): EnvelopeEditResult {
  if (state.mode !== 'contents') return refused(doc, 'wrong-mode');
  const found = findEnvelope(doc, state.groupId);
  if ('refusal' in found) return refused(doc, found.refusal);
  if (!found.group.children.some((c) => c.id === replacement.id))
    return refused(doc, 'not-a-child');
  return {
    document: {
      ...doc,
      nodes: doc.nodes.map((node) =>
        node.id === state.groupId && node.kind === 'group'
          ? {
              ...node,
              children: node.children.map((c) => (c.id === replacement.id ? replacement : c)),
            }
          : node,
      ),
    },
    refusal: null,
  };
}

function validSpecPatch(spec: EnvelopeSpec, patch: Partial<EnvelopeSpec>): boolean {
  const allowed = new Set<keyof EnvelopeSpec>(envelopeSpecFields(spec));
  for (const key of Object.keys(patch) as (keyof EnvelopeSpec)[]) {
    // Changing the envelope kind is Make, not Edit Envelope.
    if (!allowed.has(key)) return false;
  }
  const finite = (v: number | undefined) => v === undefined || Number.isFinite(v);
  if (!finite(patch.bend) || !finite(patch.horizontal) || !finite(patch.vertical)) return false;
  if (patch.fidelity !== undefined && !(patch.fidelity >= 0 && patch.fidelity <= 100)) return false;
  for (const dim of [patch.rows, patch.columns]) {
    if (dim !== undefined && (!Number.isInteger(dim) || dim < 1 || dim > 50)) return false;
  }
  if (patch.meshPoints?.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return false;
  if (patch.topSubpaths !== undefined && patch.topSubpaths.length === 0) return false;
  return true;
}

/**
 * Patch the envelope spec. Only in envelope mode, only fields for this
 * envelope kind (see envelopeSpecFields), values validated; contents
 * are untouched.
 */
export function editEnvelopeSpec(
  doc: VectorDocument,
  state: EnvelopeEditState,
  patch: Partial<EnvelopeSpec>,
): EnvelopeEditResult {
  if (state.mode !== 'envelope') return refused(doc, 'wrong-mode');
  const found = findEnvelope(doc, state.groupId);
  if ('refusal' in found) return refused(doc, found.refusal);
  if (!validSpecPatch(found.spec, patch)) return refused(doc, 'invalid-spec');
  return {
    document: {
      ...doc,
      nodes: doc.nodes.map((node) =>
        node.id === state.groupId && node.kind === 'group' && node.envelope
          ? { ...node, envelope: { ...node.envelope, ...patch } }
          : node,
      ),
    },
    refusal: null,
  };
}
