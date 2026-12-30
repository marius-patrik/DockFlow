import { describe, expect, test } from 'bun:test';
import {
  type DiagramCursor,
  diagramCursorColor,
  diagramCursorInitials,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor';
import { leaveDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/leave-diagram-cursor-message';
import { parseDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/parse-diagram-cursor-message';
import {
  pruneDiagramCursors,
  upsertDiagramCursor,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/upsert-diagram-cursor';

function cursor(overrides: Partial<DiagramCursor> = {}): DiagramCursor {
  return {
    peerId: 'peer-a',
    name: 'Ada Lovelace',
    documentKey: 'doc-1',
    x: 10,
    y: 20,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('diagram cursor messages (PLAN 56)', () => {
  test('a well-formed cursor message parses with the name capped', () => {
    const parsed = parseDiagramCursorMessage({
      kind: 'cursor',
      ...cursor({ name: 'x'.repeat(120) }),
    });
    expect(parsed?.peerId).toBe('peer-a');
    expect(parsed?.name.length).toBe(80);
    expect(parsed?.x).toBe(10);
  });

  test('malformed presence is refused by name of the check', () => {
    expect(parseDiagramCursorMessage(null)).toBeNull();
    expect(parseDiagramCursorMessage({ kind: 'teleport', ...cursor() })).toBeNull();
    expect(parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ peerId: '  ' }) })).toBeNull();
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ documentKey: '' }) }),
    ).toBeNull();
    expect(parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ x: Number.NaN }) })).toBeNull();
    expect(
      parseDiagramCursorMessage({
        kind: 'leave',
        ...cursor({ updatedAt: Number.POSITIVE_INFINITY }),
      }),
    ).toBeNull();
  });

  test('upsert keeps same-document peers, drops self, other documents and stale peers', () => {
    const options = { selfPeerId: 'me', documentKey: 'doc-1', now: 2000, staleMs: 5000 };
    const visible = upsertDiagramCursor(
      [
        cursor({ peerId: 'me' }),
        cursor({ peerId: 'peer-old', updatedAt: -10000 }),
        cursor({ peerId: 'peer-elsewhere', documentKey: 'doc-2' }),
        cursor({ peerId: 'peer-b', x: 1 }),
      ],
      cursor({ peerId: 'peer-a', x: 42 }),
      options,
    );
    expect(visible.map((entry) => entry.peerId)).toEqual(['peer-a', 'peer-b']);
    expect(visible[0]?.x).toBe(42);
  });

  test('a stale or self update removes the peer instead of showing it', () => {
    const options = { selfPeerId: 'me', documentKey: 'doc-1', now: 2000, staleMs: 5000 };
    expect(upsertDiagramCursor([cursor()], cursor({ updatedAt: -10000 }), options)).toEqual([]);
    expect(upsertDiagramCursor([], cursor({ peerId: 'me' }), options)).toEqual([]);
    expect(
      pruneDiagramCursors([cursor(), cursor({ peerId: 'peer-b', updatedAt: 0 })], 2000, 5000)
        .length,
    ).toBe(2);
    expect(pruneDiagramCursors([cursor()], 7000, 5000)).toEqual([]);
  });

  test('leave frame round-trips through the parser with the peer identity', () => {
    const leave = leaveDiagramCursorMessage({
      peerId: 'peer-a',
      name: 'Ada Lovelace',
      documentKey: 'doc-1',
      updatedAt: 3000,
    });
    expect(leave.kind).toBe('leave');
    expect(parseDiagramCursorMessage(leave)).toEqual({
      peerId: 'peer-a',
      name: 'Ada Lovelace',
      documentKey: 'doc-1',
      x: 0,
      y: 0,
      updatedAt: 3000,
    });
  });

  test('colour is stable per peer and initials take whole code points', () => {
    expect(diagramCursorColor('peer-a')).toBe(diagramCursorColor('peer-a'));
    expect(diagramCursorInitials('Ada Lovelace Byron')).toBe('AL');
    expect(diagramCursorInitials('  ')).toBe('?');
    expect(diagramCursorInitials('\u{1F600} Smile')).toBe('\u{1F600}S');
  });
});
