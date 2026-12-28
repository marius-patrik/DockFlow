import { describe, expect, test } from 'bun:test';
import { partitionConversations } from '../../src/lib/panel-ux/partition-conversations';

const conv = (id: number, kind: string, archivedAt: string | null = null) => ({
  id,
  kind,
  archivedAt,
});

describe('partitionConversations', () => {
  test('active chats and agents stay in their groups, archived collect together', () => {
    const groups = partitionConversations([
      conv(1, 'chat'),
      conv(2, 'acp'),
      conv(3, 'chat', '2026-12-28T10:00:00.000Z'),
      conv(4, 'acp', '2026-12-28T12:00:00.000Z'),
    ]);
    expect(groups.chats.map((entry) => entry.id)).toEqual([1]);
    expect(groups.agents.map((entry) => entry.id)).toEqual([2]);
    // Newest archive first.
    expect(groups.archived.map((entry) => entry.id)).toEqual([4, 3]);
  });

  test('the pinned Assistant stays out of Archived even with a timestamp', () => {
    const groups = partitionConversations([
      conv(1, 'assistant', '2026-12-28T10:00:00.000Z'),
      conv(2, 'chat'),
    ]);
    expect(groups.archived).toEqual([]);
    expect(groups.chats.map((entry) => entry.id)).toEqual([2]);
  });

  test('legacy rows without archivedAt read as active', () => {
    const groups = partitionConversations([{ id: 1, kind: 'chat' }]);
    expect(groups.chats.map((entry) => entry.id)).toEqual([1]);
    expect(groups.archived).toEqual([]);
  });
});
