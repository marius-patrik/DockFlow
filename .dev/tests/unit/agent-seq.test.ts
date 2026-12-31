import { describe, expect, test } from 'bun:test';
import { getTableColumns } from 'drizzle-orm';
import { agentPage } from '../../../packages/server/src/agent/agent-page';
import { clampReadSeq } from '../../../packages/server/src/agent/clamp-read-seq';
import { legacySeqBackfillSql } from '../../../packages/server/src/agent/legacy-seq-backfill-sql';
import { unreadCount } from '../../../packages/server/src/agent/unread-count';
import { agentMessages, conversations } from '../../../packages/server/src/db/schema';

const rows = (...seqs: number[]) => seqs.map((seq) => ({ seq }));

describe('agent seq cursors (#297)', () => {
  test('schema carries per-conversation seq + read cursor columns', () => {
    expect(getTableColumns(agentMessages).seq.name).toBe('seq');
    expect(getTableColumns(conversations).lastSeq.name).toBe('last_seq');
    expect(getTableColumns(conversations).lastReadSeq.name).toBe('last_read_seq');
  });

  test('legacy backfill SQL names the real chat_messages table', () => {
    const rendered = legacySeqBackfillSql(42).toQuery({
      escapeName: (name: string) => `"${name}"`,
      escapeParam: (index: number) => `$${index + 1}`,
      escapeString: (value: string) => `'${value}'`,
    } as never);
    expect(rendered.sql).toContain('"chat_messages"');
    expect(rendered.sql).toContain('row_number() over (order by id)');
    expect(rendered.params).toEqual([42, 42]);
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
    const page = agentPage(rows(10, 9, 8, 7), 3, 'desc');
    expect(page.messages.map((m) => m.seq)).toEqual([8, 9, 10]);
    expect(page.hasMore).toBe(true);
    expect(page.nextBeforeSeq).toBe(8);
    expect(page.nextAfterSeq).toBeNull();
  });

  test('desc page at history start is exhausted', () => {
    const page = agentPage(rows(2, 1), 3, 'desc');
    expect(page.messages.map((m) => m.seq)).toEqual([1, 2]);
    expect(page.hasMore).toBe(false);
    expect(page.nextBeforeSeq).toBeNull();
  });

  test('asc catch-up page returns newer cursor', () => {
    const page = agentPage(rows(5, 6, 7, 8), 3, 'asc');
    expect(page.messages.map((m) => m.seq)).toEqual([5, 6, 7]);
    expect(page.hasMore).toBe(true);
    expect(page.nextAfterSeq).toBe(7);
    expect(page.nextBeforeSeq).toBeNull();
  });

  test('empty page has no cursors', () => {
    expect(agentPage([], 3, 'desc')).toEqual({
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
      const page = agentPage(eligible, 2, 'desc');
      seen.unshift(...page.messages.map((m) => m.seq));
      if (!page.hasMore || page.nextBeforeSeq === null) break;
      beforeSeq = page.nextBeforeSeq;
      history.push({ seq: 8 }); // append mid-walk must not shift pages
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
