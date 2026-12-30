import { describe, expect, test } from 'bun:test';
import { dataJobActions } from '../../../packages/client/src/lib/async-data-jobs/data-job-actions';
import { queuedJobNotice } from '../../../packages/client/src/lib/async-data-jobs/queued-job-notice';
import { resolveDataJobMode } from '../../../packages/client/src/lib/async-data-jobs/resolve-data-job-mode';
import { workspaceErasureBlockedReason } from '../../../packages/client/src/lib/async-data-jobs/workspace-erasure-blocked-reason';
import { SETTING_DEFAULTS } from '../../../packages/client/src/lib/settings-defaults';

/**
 * DB jobs async UI (rows 7/8/16): workspace/account export + erasure
 * surfaces offer immediate and/or background-job actions per
 * `general.dataJobMode`; the server re-checks every refusal.
 */
describe('data job mode setting', () => {
  test('defaults to offering both run modes', () => {
    expect(SETTING_DEFAULTS['general.dataJobMode']).toBe('both');
    expect(resolveDataJobMode(SETTING_DEFAULTS['general.dataJobMode'])).toBe('both');
  });

  test('known modes pass through, junk falls back to both', () => {
    expect(resolveDataJobMode('immediate')).toBe('immediate');
    expect(resolveDataJobMode('background')).toBe('background');
    expect(resolveDataJobMode('both')).toBe('both');
    for (const junk of [undefined, null, '', 'async', 42, {}, []]) {
      expect(resolveDataJobMode(junk)).toBe('both');
    }
  });

  test('actions match the mode and always offer at least one', () => {
    expect(dataJobActions('both')).toEqual({ immediate: true, background: true });
    expect(dataJobActions('immediate')).toEqual({ immediate: true, background: false });
    expect(dataJobActions('background')).toEqual({ immediate: false, background: true });
    for (const mode of ['both', 'immediate', 'background'] as const) {
      const actions = dataJobActions(mode);
      expect(actions.immediate || actions.background).toBe(true);
    }
  });
});

describe('queued job notice', () => {
  test('coalesced repeats say already-queued, fresh jobs say queued', () => {
    expect(queuedJobNotice({ deduped: false })).toBe('queued');
    expect(queuedJobNotice({ deduped: true })).toBe('already-queued');
  });
});

describe('workspace erasure surface gate', () => {
  const ready = { role: 'owner', kind: 'shared', slug: 'team', confirmSlug: 'team' };

  test('owner + shared + exact slug is offerable (trimmed)', () => {
    expect(workspaceErasureBlockedReason(ready)).toBeNull();
    expect(workspaceErasureBlockedReason({ ...ready, confirmSlug: ' team ' })).toBeNull();
  });

  test('non-owner, personal workspace and slug mismatch block with reasons', () => {
    expect(workspaceErasureBlockedReason({ ...ready, role: 'admin' })).toBe('not-owner');
    expect(workspaceErasureBlockedReason({ ...ready, role: 'member' })).toBe('not-owner');
    expect(workspaceErasureBlockedReason({ ...ready, kind: 'personal' })).toBe('personal');
    expect(workspaceErasureBlockedReason({ ...ready, confirmSlug: '' })).toBe('slug-mismatch');
    expect(workspaceErasureBlockedReason({ ...ready, confirmSlug: 'Team' })).toBe('slug-mismatch');
  });
});
