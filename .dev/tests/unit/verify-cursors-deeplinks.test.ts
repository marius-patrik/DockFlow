import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { diagramCursorColor } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-color';
import { diagramCursorInitials } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-initials';
import {
  checkDeepLinkRegistration,
  LIVE_REMAINDER,
  simulateTwoWindowCursors,
} from '../../scripts/cursors-deeplinks-harness';

const root = path.resolve(import.meta.dir, '../../..');

/**
 * PLAN rows 88 + 90, agent-closable half (runbook
 * `.agents/requirements/cursors-deeplinks-verification.md`): the
 * two-window cursor simulation and the deep-link registration
 * contract run in the unit gate so the prep cannot rot before the
 * live DECISIONS remainder is exercised on the serving host / an
 * installed app.
 */
describe('diagram cursors two-window harness (PLAN row 88)', () => {
  test('both windows render exactly the other peer, with stable colour and initials', async () => {
    const { checks, seenByA, seenByB } = await simulateTwoWindowCursors();
    expect(checks.filter((check) => !check.ok)).toEqual([]);
    expect(seenByA.map((entry) => entry.peerId)).toEqual(['peer-ben']);
    expect(seenByB.map((entry) => entry.peerId)).toEqual(['peer-ada']);
    expect(seenByA[0]?.name).toBe('Ben Bitdiddle');
    expect(diagramCursorInitials(seenByA[0]?.name ?? '')).toBe('BB');
    expect(diagramCursorColor('peer-ben')).toBe(diagramCursorColor(seenByA[0]?.peerId ?? ''));
    expect(diagramCursorInitials(seenByB[0]?.name ?? '')).toBe('AL');
  });
});

describe('deep links installed-app registration harness (PLAN row 90)', () => {
  test('scheme registration, native wiring and web landings all hold as shipped', () => {
    const checks = checkDeepLinkRegistration(root);
    expect(checks.length).toBe(21);
    expect(checks.filter((check) => !check.ok)).toEqual([]);
    expect(checks.map((check) => check.name)).toContain(
      'native bundle registers the dockflow scheme on desktop',
    );
    expect(checks.map((check) => check.name)).toContain(
      'dockflow://, web+dockflow:// and https /link/ spellings resolve to one target',
    );
  });
});

describe('live remainder stays named, never claimed (PLAN rows 88 + 90)', () => {
  test('both rows carry a DECISIONS blocker and concrete live steps', () => {
    expect(LIVE_REMAINDER.map((remainder) => remainder.planRow)).toEqual(['88', '90']);
    for (const remainder of LIVE_REMAINDER) {
      expect(remainder.blocker).toContain('Not agent-closable — DECISIONS');
      expect(remainder.steps.length).toBe(remainder.planRow === '88' ? 4 : 5);
    }
  });
});
