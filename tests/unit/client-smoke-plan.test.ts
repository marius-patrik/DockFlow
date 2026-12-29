import { describe, expect, test } from 'bun:test';
import {
  classifySmokeControl,
  dedupeBlockers,
  isSmokeBlockerError,
  isSmokeBlockerRequestFailure,
  isSmokeBlockerResponse,
  smokeVerdict,
} from '../../scripts/client-smoke-plan';

describe('client smoke safe-click classification', () => {
  test('labelled view controls are clicked', () => {
    for (const label of ['Refresh', 'Zoom in', 'Sort by name', 'Expand', 'Search', 'Grid view'])
      expect(classifySmokeControl({ label })).toEqual({ click: true });
  });

  test('destructive, outward and creating controls are skipped with a reason', () => {
    for (const label of [
      'Delete file',
      'Sign out',
      'Save',
      'Create document',
      'Share',
      'Close tab',
      'Send message',
      // Git verbs mutate the working tree/history: the smoke sweep
      // once committed the agent's own changes from Source Control.
      'Commit',
      'Commit & push',
      'Stage all changes',
      'Stash',
    ]) {
      const decision = classifySmokeControl({ label });
      expect(decision.click).toBe(false);
      if (!decision.click) expect(decision.reason).toContain('unsafe verb');
    }
  });

  test('submit, disabled, hidden, unlabelled and opted-out controls are skipped', () => {
    expect(classifySmokeControl({ label: 'Go', type: 'submit' }).click).toBe(false);
    expect(classifySmokeControl({ label: 'Go', disabled: true }).click).toBe(false);
    expect(classifySmokeControl({ label: 'Go', visible: false }).click).toBe(false);
    expect(classifySmokeControl({ label: '  ' }).click).toBe(false);
    expect(classifySmokeControl({ label: 'Refresh', smokeOptOut: true }).click).toBe(false);
  });
});

describe('client smoke blocker classification', () => {
  test('real console errors block, HMR/extension noise does not', () => {
    expect(isSmokeBlockerError('TypeError: Cannot read properties of undefined')).toBe(true);
    expect(isSmokeBlockerError('[HMR] updated')).toBe(false);
    expect(isSmokeBlockerError('ResizeObserver loop completed')).toBe(false);
  });

  test('same-origin 4xx/5xx block, session probe and cross-origin do not', () => {
    const origin = 'http://127.0.0.1:5173';
    expect(isSmokeBlockerResponse(`${origin}/api/trpc/files.list`, 500, origin)).toBe(true);
    expect(isSmokeBlockerResponse(`${origin}/api/auth/get-session`, 401, origin)).toBe(false);
    expect(isSmokeBlockerResponse(`${origin}/api/auth/sign-in/email`, 403, origin)).toBe(false);
    expect(isSmokeBlockerResponse('https://example.com/x', 500, origin)).toBe(false);
    expect(isSmokeBlockerResponse(`${origin}/api/health`, 200, origin)).toBe(false);
  });

  test('failed requests block unless aborted', () => {
    const origin = 'http://127.0.0.1:5173';
    expect(isSmokeBlockerRequestFailure(`${origin}/api/x`, 'ERR_CONNECTION_REFUSED', origin)).toBe(
      true,
    );
    expect(isSmokeBlockerRequestFailure(`${origin}/api/x`, 'ERR_ABORTED', origin)).toBe(false);
  });

  test('verdict passes only signed in with zero blockers, counts reconcile', () => {
    const base = {
      url: 'http://127.0.0.1:5173/',
      signedIn: true,
      panelsChecked: ['Explorer'],
      panelsFailed: [],
      menusOpened: ['File'],
      menuItemsSeen: 3,
      buttonsClicked: 5,
      buttonsSkipped: { disabled: 2 },
      blockers: [],
    };
    expect(smokeVerdict(base).ok).toBe(true);
    expect(smokeVerdict(base).summary).toContain('5 buttons clicked, 2 skipped, 0 blockers');
    expect(smokeVerdict({ ...base, signedIn: false }).ok).toBe(false);
    const blocker = { where: 'panel:Music', kind: 'console' as const, detail: 'boom' };
    expect(smokeVerdict({ ...base, blockers: [blocker, blocker] }).ok).toBe(false);
    expect(dedupeBlockers([blocker, blocker])).toHaveLength(1);
  });
});
