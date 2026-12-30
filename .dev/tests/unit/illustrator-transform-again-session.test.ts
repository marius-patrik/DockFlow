import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  createDocument,
  nodeBounds,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
import {
  createTransformAgainSession,
  invokeTransformAgain,
  normalizeTransformAgainSession,
  recordSessionTransform,
  resolveTransformAgainKey,
  switchTransformAgainDocument,
  transformAgainMenuState,
} from '../../../plugins/vector/functions/illustrator/transform-again-session';
const rect = (id: string, x: number, y: number): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x,
    y,
    width: 100,
    height: 50,
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });

const recordedMove = () =>
  recordSessionTransform(
    createTransformAgainSession('doc-1'),
    { kind: 'move', dx: 120, dy: 0 },
    {
      copy: true,
    },
  ).session;

describe('transform again session (PLAN row 40)', () => {
  test('recording a real transform enables the menu with its label', () => {
    const session = recordedMove();
    expect(session.repeats).toBe(0);
    expect(transformAgainMenuState(session, 1)).toEqual({
      label: 'Transform Again: Move 120, 0',
      enabled: true,
      shortcut: 'mod+d',
      disabledReason: null,
    });
  });

  test('a no-op dialog refuses and keeps the previous recording', () => {
    const session = recordedMove();
    const attempt = recordSessionTransform(session, { kind: 'rotate', angle: 360 });
    expect(attempt.recorded).toBe(false);
    expect(attempt.refusal).toBe('no-op-transform');
    expect(attempt.session).toBe(session);
    expect(transformAgainMenuState(attempt.session, 1).label).toBe('Transform Again: Move 120, 0');
  });

  test('a new recording replaces the old one and resets the repeat count', () => {
    const doc = docWith(rect('a', 0, 0));
    const invoked = invokeTransformAgain(recordedMove(), doc, ['a'], 2);
    expect(invoked.session.repeats).toBe(2);
    const replaced = recordSessionTransform(invoked.session, { kind: 'rotate', angle: 90 });
    expect(replaced.recorded).toBe(true);
    expect(replaced.session.repeats).toBe(0);
    expect(transformAgainMenuState(replaced.session, 1).label).toBe('Transform Again: Rotate 90°');
  });

  test('menu disables by name with no recording or no selection', () => {
    expect(transformAgainMenuState(createTransformAgainSession(), 1)).toEqual({
      label: 'Transform Again',
      enabled: false,
      shortcut: 'mod+d',
      disabledReason: 'no-transform-recorded',
    });
    expect(transformAgainMenuState(recordedMove(), 0).disabledReason).toBe('no-selection');
  });

  test('Ctrl+D and Cmd+D invoke, including held-key auto-repeat', () => {
    const session = recordedMove();
    expect(resolveTransformAgainKey(session, { key: 'd', ctrlKey: true }, 1)).toEqual({
      action: 'invoke',
      reason: null,
    });
    expect(
      resolveTransformAgainKey(session, { key: 'D', metaKey: true, repeat: true }, 1).action,
    ).toBe('invoke');
  });

  test('typing targets and modified variants never invoke', () => {
    const session = recordedMove();
    expect(
      resolveTransformAgainKey(session, { key: 'd', ctrlKey: true, targetKind: 'input' }, 1).reason,
    ).toBe('typing-target');
    expect(
      resolveTransformAgainKey(
        session,
        { key: 'd', ctrlKey: true, targetKind: 'content-editable' },
        1,
      ).reason,
    ).toBe('typing-target');
    expect(
      resolveTransformAgainKey(session, { key: 'd', ctrlKey: true, shiftKey: true }, 1).reason,
    ).toBe('modified-shortcut');
    expect(
      resolveTransformAgainKey(session, { key: 'd', ctrlKey: true, altKey: true }, 1).reason,
    ).toBe('modified-shortcut');
    expect(resolveTransformAgainKey(session, { key: 'd' }, 1).reason).toBe('missing-modifier');
    expect(
      resolveTransformAgainKey(session, { key: 'd', ctrlKey: true, metaKey: true }, 1).reason,
    ).toBe('missing-modifier');
    expect(resolveTransformAgainKey(session, { key: 'x', ctrlKey: true }, 1).reason).toBe(
      'not-transform-again-key',
    );
  });

  test('key resolution reports the menu disabled reason', () => {
    expect(
      resolveTransformAgainKey(createTransformAgainSession(), { key: 'd', ctrlKey: true }, 1)
        .reason,
    ).toBe('no-transform-recorded');
    expect(resolveTransformAgainKey(recordedMove(), { key: 'd', ctrlKey: true }, 0).reason).toBe(
      'no-selection',
    );
  });

  test('invoke chains copies, keeps the recording, counts repeats', () => {
    const doc = docWith(rect('a', 0, 0), rect('b', 500, 0));
    const first = invokeTransformAgain(recordedMove(), doc, ['a']);
    expect(first.result.applied).toBe(1);
    expect(first.result.document.nodes).toHaveLength(3);
    const second = invokeTransformAgain(first.session, first.result.document, first.result.nodeIds);
    expect(second.session.repeats).toBe(2);
    expect(second.result.document.nodes).toHaveLength(4);
    const xs = second.result.document.nodes.map((n) => nodeBounds(n).x).sort((p, q) => p - q);
    [0, 120, 240, 500].forEach((x, i) => {
      expect(xs[i]).toBeCloseTo(x);
    });
  });

  test('invoke onto a different selection repeats the same transform', () => {
    const doc = docWith(rect('a', 0, 0), rect('b', 500, 0));
    const result = invokeTransformAgain(recordedMove(), doc, ['b']);
    expect(result.result.applied).toBe(1);
    const xs = result.result.document.nodes.map((n) => nodeBounds(n).x).sort((p, q) => p - q);
    [0, 500, 620].forEach((x, i) => {
      expect(xs[i]).toBeCloseTo(x);
    });
  });

  test('a refused invoke leaves the session untouched', () => {
    const session = recordedMove();
    const refused = invokeTransformAgain(session, docWith(rect('a', 0, 0)), []);
    expect(refused.result.refusal).toBe('no-selection');
    expect(refused.session).toBe(session);
  });

  test('switching documents clears the recording, same document keeps it', () => {
    const session = recordedMove();
    expect(switchTransformAgainDocument(session, 'doc-1')).toBe(session);
    const switched = switchTransformAgainDocument(session, 'doc-2');
    expect(switched.last).toBeNull();
    expect(switched.documentId).toBe('doc-2');
    expect(transformAgainMenuState(switched, 1).disabledReason).toBe('no-transform-recorded');
  });

  test('normalize round-trips a recorded session', () => {
    const session = invokeTransformAgain(recordedMove(), docWith(rect('a', 0, 0)), ['a']).session;
    const restored = normalizeTransformAgainSession(JSON.parse(JSON.stringify(session)));
    expect(restored.documentId).toBe('doc-1');
    expect(restored.repeats).toBe(1);
    expect(transformAgainMenuState(restored, 1).label).toBe('Transform Again: Move 120, 0');
    expect(restored.last?.copy).toBe(true);
  });

  test('normalize collapses junk and invalid recordings to empty', () => {
    expect(normalizeTransformAgainSession(null).last).toBeNull();
    expect(normalizeTransformAgainSession('nope').last).toBeNull();
    const invalid = normalizeTransformAgainSession({
      documentId: 'doc-9',
      repeats: 5,
      last: { spec: { kind: 'move', dx: 0, dy: 0 } },
    });
    expect(invalid.last).toBeNull();
    expect(invalid.repeats).toBe(0);
    expect(invalid.documentId).toBe('doc-9');
    const badPivot = normalizeTransformAgainSession({
      last: {
        spec: { kind: 'rotate', angle: 45 },
        pivot: { x: 'left', y: 0 },
        referencePoint: 99,
      },
    });
    expect(badPivot.last?.pivotMode).toBe('reference');
    expect(badPivot.last?.referencePoint).toBe(4);
  });
});
