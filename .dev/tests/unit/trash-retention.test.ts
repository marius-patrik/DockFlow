import { describe, expect, test } from 'bun:test';
import { resolveTrashRetentionDays } from '../../../packages/client/src/lib/trash-retention/resolve-trash-retention-days';
import { isTrashExpired } from '../../../packages/server/src/file-trash/is-trash-expired';

const DAY = 24 * 60 * 60 * 1000;

describe('trash retention setting (UX §12)', () => {
  test('setting resolves to whole days clamped to 1..365', () => {
    expect(resolveTrashRetentionDays(7)).toBe(7);
    expect(resolveTrashRetentionDays(7.6)).toBe(8);
    expect(resolveTrashRetentionDays(0)).toBe(1);
    expect(resolveTrashRetentionDays(9999)).toBe(365);
    expect(resolveTrashRetentionDays(undefined)).toBe(30);
    expect(resolveTrashRetentionDays('7')).toBe(30);
  });

  test('expiry follows the configured retention', () => {
    const deletedAt = new Date(0).toISOString();
    expect(isTrashExpired(deletedAt, 8 * DAY, 7)).toBe(true);
    expect(isTrashExpired(deletedAt, 8 * DAY, 30)).toBe(false);
    expect(isTrashExpired(deletedAt, 31 * DAY)).toBe(true);
  });
});
