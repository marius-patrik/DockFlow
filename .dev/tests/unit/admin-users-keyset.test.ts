import { describe, expect, test } from 'bun:test';
import { fetchAllKeysetPages } from '../../../packages/client/src/lib/fetch-all-keyset-pages';
import { effectiveAccountRoleFromFacts } from '../../../packages/server/src/account-role';
import { adminUsersKeysetPage } from '../../../packages/server/src/admin-users-keyset-page';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';

/**
 * database.md §22: admin.users pages by (createdAt, id) keyset
 * cursor; effective roles resolve from aggregate facts so a page
 * never loads every account; the Host access admin pages through
 * the whole list.
 */
const account = (id: string, createdAt: string) => ({ id, createdAt: new Date(createdAt) });

describe('admin users keyset page (§22)', () => {
  test('returns the page and a cursor at the last returned account, probe row withheld', () => {
    const page = adminUsersKeysetPage(
      [
        account('a', '2026-12-30T08:00:00.000Z'),
        account('b', '2026-12-30T09:00:00.000Z'),
        account('c', '2026-12-30T10:00:00.000Z'),
      ],
      2,
    );
    expect(page.items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: '2026-12-30T09:00:00.000Z',
      id: 'b',
    });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = adminUsersKeysetPage([account('a', '2026-12-30T08:00:00.000Z')], 1);
    expect(page.items.map((item) => item.id)).toEqual(['a']);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(adminUsersKeysetPage([], 50)).toEqual({ items: [], nextCursor: null });
  });

  test('accounts sharing a createdAt keep the id tie-break in the cursor', () => {
    const at = '2026-12-30T10:00:00.000Z';
    const page = adminUsersKeysetPage([account('a', at), account('b', at), account('c', at)], 2);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({ createdAt: at, id: 'b' });
  });
});

describe('effective role from facts (§22)', () => {
  const member = { id: 'u2', email: 'member@example.com', role: 'member' };

  test('stored owner and admin win over every fact', () => {
    expect(
      effectiveAccountRoleFromFacts(
        { id: 'u1', email: 'owner@example.com', role: 'owner' },
        { storedOwnerExists: false, oldestAccountId: 'u9', configuredOwnerEmail: null },
      ),
    ).toBe('owner');
    expect(
      effectiveAccountRoleFromFacts(
        { id: 'u3', email: 'admin@example.com', role: 'admin' },
        { storedOwnerExists: true, oldestAccountId: 'u1', configuredOwnerEmail: null },
      ),
    ).toBe('admin');
  });

  test('a stored owner elsewhere makes members stay members', () => {
    expect(
      effectiveAccountRoleFromFacts(member, {
        storedOwnerExists: true,
        oldestAccountId: 'u2',
        configuredOwnerEmail: 'member@example.com',
      }),
    ).toBe('member');
  });

  test('bootstrap: configured owner email wins, else the oldest account owns', () => {
    expect(
      effectiveAccountRoleFromFacts(member, {
        storedOwnerExists: false,
        oldestAccountId: 'u1',
        configuredOwnerEmail: ' Member@Example.com ',
      }),
    ).toBe('owner');
    expect(
      effectiveAccountRoleFromFacts(member, {
        storedOwnerExists: false,
        oldestAccountId: 'u2',
        configuredOwnerEmail: null,
      }),
    ).toBe('owner');
    expect(
      effectiveAccountRoleFromFacts(member, {
        storedOwnerExists: false,
        oldestAccountId: 'u1',
        configuredOwnerEmail: null,
      }),
    ).toBe('member');
  });
});

describe('fetchAllKeysetPages for admin.users (§22)', () => {
  test('concatenates every page in order', async () => {
    const rows = [
      account('a', '2026-12-30T08:00:00.000Z'),
      account('b', '2026-12-30T09:00:00.000Z'),
      account('c', '2026-12-30T10:00:00.000Z'),
    ];
    const items = await fetchAllKeysetPages(async (cursor) => {
      const after = cursor
        ? rows.filter((row) => {
            const decoded = decodeKeysetCursor(cursor);
            return (
              row.createdAt.toISOString() > decoded.createdAt ||
              (row.createdAt.toISOString() === decoded.createdAt && row.id > decoded.id)
            );
          })
        : rows;
      return adminUsersKeysetPage(after.slice(0, 3), 2);
    });
    expect(items.map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });
});
