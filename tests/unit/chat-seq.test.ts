import { describe, expect, test } from 'bun:test';
import { getTableColumns } from 'drizzle-orm';
import { chatMessages, conversations } from '../../src/db/schema';
import { chatPage, clampReadSeq, unreadCount } from '../../src/server/chat/chat-seq';

const rows = (...seqs: number[]) => seqs.map((seq) => ({ seq }));

describe('chat seq cursors (#297)', () => {
  test('schema carries per-conversation seq + read cursor columns', () => {
    expect(getTableColumns(chatMessages).seq.name).toBe('seq');
    expect(getTableColumns(conversations).lastSeq.name).toBe('last_seq');
    expect(getTableColumns(conversations).lastReadSeq.name).toBe('last_read_seq');
  });

  test('unreadCount never goes negative', () => {
    expect(unreadCount(10, 4)).toBe(6);
    expect(unreadCount(4, 10)).toBe(0);
    expect(unreadCount(0, 0)).toBe(0);
  });

  test('clampReadSeq is monotonic and capped at lastSeq', () => {
    const cursors = { lastSeq: 10, lastReadSeq: 4, unreadCount: 6 };
    expect(clampReadSeq(7, cursors)).toBe(7);
    expect(clampReadSeq(2, cursors)).toBe(4);
    expect(clampReadSeq(99, cursors)).toBe(10);
  });

  test('desc keyset page returns ascending messages + older cursor', () => {
    // Fetched newest-first with limit+1 rows.
    const page = chatPage(rows(10, 9, 8, 7), 3, 'desc');
    expect(page.messages.map((m) => m.seq)).toEqual([8, 9, 10]);
    expect(page.hasMore).toBe(true);
    expect(page.nextBeforeSeq).toBe(8);
    expect(page.nextAfterSeq).toBeNull();
  });

  test('desc page at history start is exhausted', () => {
    const page = chatPage(rows(2, 1), 3, 'desc');
    expect(page.messages.map((m) => m.seq)).toEqual([1, 2]);
    expect(page.hasMore).toBe(false);
    expect(page.nextBeforeSeq).toBeNull();
  });

  test('asc catch-up page returns newer cursor', () => {
    const page = chatPage(rows(5, 6, 7, 8), 3, 'asc');
    expect(page.messages.map((m) => m.seq)).toEqual([5, 6, 7]);
    expect(page.hasMore).toBe(true);
    expect(page.nextAfterSeq).toBe(7);
    expect(page.nextBeforeSeq).toBeNull();
  });

  test('empty page has no cursors', () => {
    expect(chatPage([], 3, 'desc')).toEqual({
      messages: [],
      nextBeforeSeq: null,
      nextAfterSeq: null,
      hasMore: false,
    });
  });

  test('keyset walk covers history exactly once despite appends', () => {
    const history = rows(1, 2, 3, 4, 5, 6, 7);
    const seen: number[] = [];
    let beforeSeq: number | undefined;
    for (;;) {
      const eligible = history
        .filter((m) => beforeSeq === undefined || m.seq < beforeSeq)
        .sort((a, b) => b.seq - a.seq)
        .slice(0, 3);
      const page = chatPage(eligible, 2, 'desc');
      seen.unshift(...page.messages.map((m) => m.seq));
      if (!page.hasMore || page.nextBeforeSeq === null) break;
      beforeSeq = page.nextBeforeSeq;
      history.push({ seq: 8 }); // append mid-walk must not shift pages
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
