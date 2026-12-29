import { describe, expect, test } from 'bun:test';
import { a11yAudit } from '../../../packages/client/src/lib/measurement/a11y-audit';
import { copyLint } from '../../../packages/client/src/lib/measurement/copy-lint';
import { validateHeuristicReview } from '../../../packages/client/src/lib/measurement/heuristic-review';
import { keyboardTaskScripts } from '../../../packages/client/src/lib/measurement/keyboard-task-scripts';
import { screenshotMatrix } from '../../../packages/client/src/lib/measurement/screenshot-matrix';
import { allPermissionPrompts } from '../../../packages/client/src/lib/trust/all-permission-prompts';
import { dataControlCategories } from '../../../packages/client/src/lib/trust/data-control-categories';
import { privacyIndicators } from '../../../packages/client/src/lib/trust/privacy-indicators';
import { dismissSecurityWarning } from '../../../packages/client/src/lib/trust/security-warning-dismissal';
import { visibleSecurityWarnings } from '../../../packages/client/src/lib/trust/visible-security-warnings';

describe('UX checklist F (§21 trust, §23 measurement)', () => {
  test('every permission prompt explains why, scope and revoke', () => {
    const prompts = allPermissionPrompts();
    expect(prompts.map((p) => p.kind)).toEqual([
      'clipboard',
      'notifications',
      'camera',
      'microphone',
      'agent-files',
      'agent-terminal',
    ]);
    for (const p of prompts) {
      expect(p.whyKey).toContain(p.kind);
      expect(p.scopeKey).toContain('scope');
      expect(p.revokeKey).toContain('revoke');
    }
  });

  test('data controls name exact scope and actions per category', () => {
    const cats = dataControlCategories();
    expect(cats.find((c) => c.id === 'account')?.actions).toEqual(['export', 'delete']);
    expect(cats.find((c) => c.id === 'clipboard')?.actions).toEqual(['clear']);
    for (const c of cats) expect(c.scopeKey).toContain(c.id);
  });

  test('privacy indicators show exactly the active states', () => {
    expect(
      privacyIndicators({
        privateTab: true,
        vaultUnlocked: false,
        agentRunning: true,
        syncPaused: false,
      }).map((i) => i.id),
    ).toEqual(['privateTab', 'agentRunning']);
  });

  test('security warning dismissal is remembered with its reason', () => {
    const warning = { id: 'w1', titleKey: 't', actionKey: 'a' };
    const dismissal = dismissSecurityWarning(warning, 'expected on this network', new Date(0));
    expect(dismissal.reason).toBe('expected on this network');
    expect(visibleSecurityWarnings([warning], [dismissal])).toEqual([]);
    expect(() => dismissSecurityWarning(warning, '  ', new Date(0))).toThrow();
  });

  test('screenshot matrix covers panel × state × profile × width', () => {
    const cases = screenshotMatrix(['explorer', 'agent']);
    expect(cases.length).toBe(3 * 3 * 5 * 3);
    expect(cases.some((c) => c.id === 'agent-error-claude-480')).toBe(true);
  });

  test('a11y audit passes clean elements and flags each rule', () => {
    expect(
      a11yAudit([
        { id: 'ok', accessibleName: 'Save', widthPx: 32, heightPx: 32, contrastRatio: 7 },
      ]),
    ).toEqual([]);
    const findings = a11yAudit([
      { id: 'bad', accessibleName: '', widthPx: 16, heightPx: 16, contrastRatio: 2 },
    ]);
    expect(findings.map((f) => f.rule)).toEqual(['accessible-name', 'target-size', 'contrast']);
  });

  test('keyboard task scripts cover the five named tasks with steps', () => {
    const tasks = keyboardTaskScripts();
    expect(tasks.map((t) => t.id)).toEqual([
      'sign-in',
      'open-file',
      'commit',
      'send-agent-message',
      'unlock-vault',
    ]);
    for (const t of tasks) expect(t.steps.length).toBeGreaterThan(2);
  });

  test('copy lint passes clean copy and flags voice violations', () => {
    expect(copyLint({ save: 'Save changes' })).toEqual([]);
    expect(copyLint({ save: 'Oops, simply save' }).length).toBe(2);
  });

  test('heuristic review validates date, reviewer and Nielsen range', () => {
    expect(
      validateHeuristicReview({
        date: '2026-12-28',
        reviewer: 'Alex',
        findings: [{ heuristic: 1, box: 'Show sync state in status bar' }],
      }),
    ).toEqual([]);
    expect(
      validateHeuristicReview({
        date: '28/12',
        reviewer: '',
        findings: [{ heuristic: 11, box: '' }],
      }).length,
    ).toBe(4);
  });
});
