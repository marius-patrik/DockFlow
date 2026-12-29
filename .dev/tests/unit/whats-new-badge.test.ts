import { describe, expect, test } from 'bun:test';
import { whatsNewBadgeAfterHelpOpen } from '../../../packages/client/src/lib/help/whats-new-badge-after-help-open';

describe('whatsNewBadgeAfterHelpOpen (TODO row 51)', () => {
  test('opening What’s new clears the unseen badge in-session', () => {
    expect(whatsNewBadgeAfterHelpOpen(true, 'whats-new')).toBe(false);
  });
  test('other Help sections keep the badge until What’s new opens', () => {
    expect(whatsNewBadgeAfterHelpOpen(true, 'shortcuts')).toBe(true);
    expect(whatsNewBadgeAfterHelpOpen(true, 'about')).toBe(true);
    expect(whatsNewBadgeAfterHelpOpen(false, 'whats-new')).toBe(false);
  });
});
