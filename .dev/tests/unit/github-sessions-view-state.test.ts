import { describe, expect, test } from 'bun:test';
import { githubSessionsViewState } from '../../../packages/client/src/lib/github-sessions-view-state';

/**
 * Sessions handoff view state (PLAN row 58). Once the web-only
 * sessions/security-log links have loaded, a background refresh —
 * running or failed — keeps the last good handoff on screen; only a
 * first load with nothing to show is loading/error.
 */

const handoff = {
  apiAvailable: false,
  hostname: 'github.example.com:8443',
  sessionsUrl: 'https://github.example.com:8443/settings/sessions',
  securityLogUrl: 'https://github.example.com:8443/settings/security-log',
};

describe('githubSessionsViewState', () => {
  test('first load with no handoff yet is loading', () => {
    expect(
      githubSessionsViewState({ isPending: true, isFetching: true, data: undefined, error: null }),
    ).toEqual({ kind: 'loading' });
  });

  test('first load failure with no handoff is the error state', () => {
    const error = new Error('GitHub is not connected');
    expect(
      githubSessionsViewState({ isPending: false, isFetching: false, data: undefined, error }),
    ).toEqual({ kind: 'error', error });
  });

  test('loaded handoff is ready and not refreshing', () => {
    expect(
      githubSessionsViewState({ isPending: false, isFetching: false, data: handoff, error: null }),
    ).toEqual({ kind: 'ready', data: handoff, refreshing: false, refreshError: null });
  });

  test('re-check keeps the last good handoff visible while refreshing', () => {
    expect(
      githubSessionsViewState({ isPending: false, isFetching: true, data: handoff, error: null }),
    ).toEqual({ kind: 'ready', data: handoff, refreshing: true, refreshError: null });
  });

  test('failed re-check keeps the links and carries the failure as a notice', () => {
    const error = new Error('upstream 503');
    expect(
      githubSessionsViewState({ isPending: false, isFetching: false, data: handoff, error }),
    ).toEqual({ kind: 'ready', data: handoff, refreshing: false, refreshError: error });
  });

  test('a newer handoff replaces the old host wholesale', () => {
    const moved = { ...handoff, hostname: 'github.com' };
    const view = githubSessionsViewState({
      isPending: false,
      isFetching: false,
      data: moved,
      error: null,
    });
    expect(view.kind).toBe('ready');
    if (view.kind === 'ready') expect(view.data.hostname).toBe('github.com');
  });
});
