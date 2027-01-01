import { describe, expect, test } from 'bun:test';
import { caseNotExercised } from '../../scripts/case-not-exercised';
import { classifySmokeControl } from '../../scripts/classify-smoke-control';
import { dedupeBlockers } from '../../scripts/dedupe-blockers';
import { isSmokeBlockerConsole } from '../../scripts/is-smoke-blocker-console';
import { isSmokeBlockerError } from '../../scripts/is-smoke-blocker-error';
import { isSmokeBlockerRequestFailure } from '../../scripts/is-smoke-blocker-request-failure';
import { isSmokeBlockerResponse } from '../../scripts/is-smoke-blocker-response';
import { isTrpcUrl } from '../../scripts/is-trpc-url';
import { orderSmokeControls } from '../../scripts/order-smoke-controls';
import { smokeControlKey } from '../../scripts/smoke-control-key';
import { SMOKE_REJECTION_INIT_SCRIPT } from '../../scripts/smoke-rejection-init-script';
import { smokeVerdict } from '../../scripts/smoke-verdict';
import { trpcErrorFromPayload } from '../../scripts/trpc-error-from-payload';

describe('client smoke safe-click classification', () => {
  test('labelled view controls are clicked', () => {
    for (const label of [
      'Refresh',
      'Zoom in',
      'Sort by name',
      'Expand',
      'Search',
      'Grid view',
      'Open document',
      'Preview sheet',
      'Next page',
      'Previous track',
      'Toggle grid',
      'Hide tables sidebar',
      'Show in viewport',
      'Filter playlist',
      'Find in schematic',
      'Select all',
      'Inspect checkpoint view',
    ])
      expect(classifySmokeControl({ label })).toEqual({ click: true });
  });

  test('workspace-mutating controls are skipped with a reason', () => {
    for (const label of [
      // Workspace / document data.
      'Duplicate workspace',
      'Rename workspace',
      'Move layer up',
      'Insert row',
      'Paste',
      'Cut',
      'Edit shell layout',
      'Copy code',
      'Accept suggestion',
      'Choose a colour',
      'Increase font size',
      'Decrease font size',
      'Load files into stack',
      'Place file',
      'Swap currencies',
      'Extract archive',
      'Migrate legacy library file',
      'Dismiss',
      'Unbind',
      // Persisted state: active workspace, pins, locks, membership.
      'Switch workspace',
      'Pin table',
      'Unpin',
      'Lock',
      'Unlock vault',
      'Enable',
      'Disable',
      'Activate theme',
      'Deactivate',
      'Star',
      'Bookmark',
      'Mark as read',
      'Unarchive',
      'Follow',
      'Subscribe',
      'Mute',
      // Running work, playback, outward reach.
      'Run',
      'Start',
      'Launch',
      'Connect GitHub',
      'Attach files',
      'Assign to agent',
      'Schedule',
      'Generate API key',
      'Regenerate answer',
      'Build a playlist',
      'Render scene',
      'Play preview',
      'Pause',
      'Seek timeline',
      'Skip track',
      'Test connection',
      'Debug',
      'Ask AI',
      'Translate',
      'Scan network',
      'Check for updates',
      'Retry',
      'Try again',
      'Print',
      'Capture screenshot',
      'Backup',
      'Restore backup',
      // Content transforms.
      'Format document',
      'Replace this match',
      'Convert profile',
      'Distribute horizontally',
      'Align bounds',
      'Crop',
      'Rotate shape',
      'Scale',
      'Split clip',
      'Group',
      'Ungroup',
      'Flatten layers',
      'Route net',
      // Account, session, consent, settings.
      'Sign in',
      'Log in',
      'Register',
      'Verify',
      'Authorize',
      'Grant access',
      'Update',
      'Change password',
      'Set as default',
      'Use template',
      'Cancel',
      'Finish',
      // Git history / remotes beyond fetch/pull/push.
      'Rebase',
      'Unstage',
      'Cherry-pick',
      'Clone repository',
      'Fork repository',
    ]) {
      const decision = classifySmokeControl({ label });
      expect(decision.click).toBe(false);
      if (!decision.click) expect(decision.reason).toContain('unsafe verb');
    }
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
      // Git remote operations are outward actions; in a repo with
      // no remote they also 400 (CI 52464500308).
      'Fetch',
      'Pull',
      'Push',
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

  test('declared effect at the definition site beats label verbs', () => {
    // A view-only control whose label carries an unsafe verb is
    // clicked when it declares data-smoke="safe"; a declared skip
    // is never clicked however benign the label.
    expect(classifySmokeControl({ label: 'Delete view', smokeEffect: 'safe' })).toEqual({
      click: true,
    });
    expect(classifySmokeControl({ label: 'Refresh', smokeEffect: 'skip' }).click).toBe(false);
    // Declaration never overrides submit/disabled/hidden.
    expect(
      classifySmokeControl({ label: 'Delete view', smokeEffect: 'safe', type: 'submit' }).click,
    ).toBe(false);
    expect(
      classifySmokeControl({ label: 'Delete view', smokeEffect: 'safe', disabled: true }).click,
    ).toBe(false);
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

describe('no-client-errors gate classification (planted errors)', () => {
  test('planted console error and app warning block, third-party warning does not', () => {
    expect(isSmokeBlockerConsole('error', 'planted boom')).toBe(true);
    expect(isSmokeBlockerConsole('warning', 'planted app warning: layout conflict')).toBe(true);
    expect(isSmokeBlockerConsole('warning', 'Download the React DevTools extension')).toBe(false);
    expect(isSmokeBlockerConsole('log', 'planted info')).toBe(false);
  });

  test('cross-origin API failures block, cross-origin non-API does not', () => {
    const origin = 'http://127.0.0.1:5173';
    expect(isSmokeBlockerResponse('https://api.example.com/api/trpc/git.status', 400, origin)).toBe(
      true,
    );
    expect(isSmokeBlockerResponse('https://fonts.example.com/font.woff2', 500, origin)).toBe(false);
    expect(
      isSmokeBlockerRequestFailure('https://api.example.com/trpc/x', 'ERR_FAILED', origin),
    ).toBe(true);
  });

  test('planted tRPC error payloads on HTTP 200 are detected', () => {
    expect(trpcErrorFromPayload('{"error":{"message":"planted","code":-32000}}')).toContain(
      'planted',
    );
    expect(
      trpcErrorFromPayload('[{"result":{"data":{}}},{"error":{"message":"batch planted"}}]'),
    ).toContain('batch planted');
    expect(trpcErrorFromPayload('{"result":{"data":{"ok":true}}}')).toBeNull();
    expect(trpcErrorFromPayload('not json')).toBeNull();
    // CAD kernel absent is an honest unavailable state on smoke
    // servers, not a blocker; other precondition failures still are.
    expect(
      trpcErrorFromPayload(
        '{"error":{"message":"CAD kernel (OCCT) is not installed on the server yet","code":-32012}}',
      ),
    ).toBeNull();
    expect(
      trpcErrorFromPayload('{"error":{"message":"other precondition","code":-32012}}'),
    ).toContain('other precondition');
    expect(isTrpcUrl('http://127.0.0.1:5173/api/trpc/layouts.save')).toBe(true);
    expect(isTrpcUrl('http://127.0.0.1:5173/api/health')).toBe(false);
  });

  test('a deterministic case that did not exercise blocks, exercised passes', () => {
    expect(caseNotExercised('layout-concurrency', false)).toContain('did not exercise');
    expect(caseNotExercised('layout-concurrency', true)).toBeNull();
  });

  test('rejection capture init script installs an unhandledrejection listener', () => {
    expect(SMOKE_REJECTION_INIT_SCRIPT).toContain('unhandledrejection');
    expect(SMOKE_REJECTION_INIT_SCRIPT).toContain('__dockflowSmokeRejections');
  });
});

describe('client smoke control scope', () => {
  test('shell chrome dedupes across panels, panel and toolbar controls do not', () => {
    const shell = { label: 'Notifications', scope: 'shell' as const };
    expect(smokeControlKey(shell, 'Explorer')).toBe(smokeControlKey(shell, 'Video'));
    const panel = { label: 'Refresh', scope: 'panel' as const, panelId: 'files' };
    expect(smokeControlKey(panel, 'Explorer')).not.toBe(
      smokeControlKey({ ...panel, panelId: 'git' }, 'Source Control'),
    );
    const toolbar = { label: 'Save', scope: 'toolbar' as const };
    expect(smokeControlKey(toolbar, 'Sheet')).not.toBe(smokeControlKey(toolbar, 'Document'));
  });

  test('ordering spends the click cap on panel controls first', () => {
    const ordered = orderSmokeControls([
      { label: 'Account', scope: 'shell' as const },
      { label: 'Save', scope: 'toolbar' as const },
      { label: 'Refresh', scope: 'panel' as const, panelId: 'files' },
      { label: 'Zoom in', scope: 'panel' as const, panelId: 'files' },
    ]);
    expect(ordered.map((c) => c.label)).toEqual(['Refresh', 'Zoom in', 'Save', 'Account']);
  });
});
