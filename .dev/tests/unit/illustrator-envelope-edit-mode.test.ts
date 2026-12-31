import { describe, expect, test } from 'bun:test';
import { defaultEnvelope } from '../../../plugins/vector/functions/illustrator/containers';
import {
  editEnvelopeContents,
  editEnvelopeSpec,
  enterEnvelopeEdit,
  exitEnvelopeEdit,
  toggleEnvelopeEdit,
} from '../../../plugins/vector/functions/illustrator/envelope-edit-mode';
import {
  createDocument,
  type EnvelopeSpec,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';

const rect = (id: string, x = 0): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x,
    y: 0,
    width: 100,
    height: 50,
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
  }) as VectorNode;

const envelopeGroup = (spec: EnvelopeSpec, children: VectorNode[], locked = false): VectorNode =>
  ({
    kind: 'group',
    id: 'env',
    name: 'Envelope',
    children,
    envelope: spec,
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });

describe('envelope edit mode (PLAN row 40, parity §14)', () => {
  test('enter defaults to contents: children editable, spec not', () => {
    const doc = docWith(envelopeGroup(defaultEnvelope('warp'), [rect('a'), rect('b')]));
    const target = enterEnvelopeEdit(doc, 'env');
    expect(target.refusal).toBeNull();
    expect(target.state).toEqual({ groupId: 'env', mode: 'contents' });
    expect(target.editableChildIds).toEqual(['a', 'b']);
    expect(target.editableSpecFields).toEqual([]);
  });

  test('toggle to envelope: spec fields per kind, no children editable', () => {
    const doc = docWith(envelopeGroup(defaultEnvelope('mesh'), [rect('a')]));
    const contents = enterEnvelopeEdit(doc, 'env');
    if (!contents.state) throw new Error('expected state');
    const envelope = toggleEnvelopeEdit(doc, contents.state);
    expect(envelope.state?.mode).toBe('envelope');
    expect(envelope.editableChildIds).toEqual([]);
    expect(envelope.editableSpecFields).toEqual([
      'rows',
      'columns',
      'meshPoints',
      'fidelity',
      'preserveShape',
      'distortAppearance',
      'distortPattern',
      'distortGradient',
    ]);
    if (!envelope.state) throw new Error('expected state');
    expect(toggleEnvelopeEdit(doc, envelope.state).state?.mode).toBe('contents');
    expect(exitEnvelopeEdit(envelope.state)).toEqual({ selectionIds: ['env'] });
  });

  test('contents edit only in contents mode; spec untouched', () => {
    const spec = defaultEnvelope('warp');
    const doc = docWith(envelopeGroup(spec, [rect('a')]));
    const contents = enterEnvelopeEdit(doc, 'env').state;
    if (!contents) throw new Error('expected state');
    const moved = editEnvelopeContents(doc, contents, rect('a', 40));
    expect(moved.refusal).toBeNull();
    const group = moved.document.nodes[0];
    if (group?.kind !== 'group') throw new Error('expected group');
    expect(group.envelope).toEqual(spec);
    expect((group.children[0] as { x: number }).x).toBe(40);

    const envelope = toggleEnvelopeEdit(doc, contents).state;
    if (!envelope) throw new Error('expected state');
    const wrong = editEnvelopeContents(doc, envelope, rect('a', 40));
    expect(wrong.refusal).toBe('wrong-mode');
    expect(wrong.document).toBe(doc);
    expect(editEnvelopeContents(doc, contents, rect('zzz')).refusal).toBe('not-a-child');
  });

  test('spec edit only in envelope mode, kind fields only, validated', () => {
    const doc = docWith(envelopeGroup(defaultEnvelope('warp'), [rect('a')]));
    const contents = enterEnvelopeEdit(doc, 'env').state;
    if (!contents) throw new Error('expected state');
    expect(editEnvelopeSpec(doc, contents, { bend: 10 }).refusal).toBe('wrong-mode');

    const envelope = toggleEnvelopeEdit(doc, contents).state;
    if (!envelope) throw new Error('expected state');
    const bent = editEnvelopeSpec(doc, envelope, { bend: 10, fidelity: 80 });
    expect(bent.refusal).toBeNull();
    const group = bent.document.nodes[0];
    if (group?.kind !== 'group') throw new Error('expected group');
    expect(group.envelope?.bend).toBe(10);
    expect(group.children).toHaveLength(1);

    // Mesh fields on a warp envelope, kind change, and junk values refuse.
    expect(editEnvelopeSpec(doc, envelope, { rows: 2 }).refusal).toBe('invalid-spec');
    expect(editEnvelopeSpec(doc, envelope, { mode: 'mesh' }).refusal).toBe('invalid-spec');
    expect(editEnvelopeSpec(doc, envelope, { bend: Number.NaN }).refusal).toBe('invalid-spec');
    expect(editEnvelopeSpec(doc, envelope, { fidelity: 101 }).refusal).toBe('invalid-spec');
  });

  test('named refusals: missing, non-envelope, locked, empty, missing top object', () => {
    const doc = docWith(rect('a'), envelopeGroup(defaultEnvelope('warp'), [rect('b')], true));
    expect(enterEnvelopeEdit(doc, 'nope').refusal).toBe('not-found');
    expect(enterEnvelopeEdit(doc, 'a').refusal).toBe('not-envelope');
    expect(enterEnvelopeEdit(doc, 'env').refusal).toBe('locked');

    const empty = docWith(envelopeGroup(defaultEnvelope('warp'), []));
    expect(enterEnvelopeEdit(empty, 'env').refusal).toBe('empty-contents');

    const top = docWith(envelopeGroup(defaultEnvelope('top-object'), [rect('a')]));
    expect(enterEnvelopeEdit(top, 'env', 'contents').refusal).toBeNull();
    expect(enterEnvelopeEdit(top, 'env', 'envelope').refusal).toBe('missing-top-object');
  });
});
