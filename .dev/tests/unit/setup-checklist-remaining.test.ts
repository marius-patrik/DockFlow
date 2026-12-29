import { describe, expect, test } from 'bun:test';
import { setupChecklistRemaining } from '../../../packages/client/src/lib/setup-checklist-remaining';

const ok = (id: string) => ({ id, state: 'ok' });
const attention = (id: string) => ({ id, state: 'attention' });

describe('setupChecklistRemaining', () => {
  test('all checklist steps done badges zero despite extra server attention', () => {
    const items = [
      ok('account'),
      ok('github'),
      ok('agent'),
      attention('vault'),
      attention('backup'),
      attention('providers'),
    ];
    expect(setupChecklistRemaining(['profile', 'first'], items)).toBe(0);
  });

  test('counts unvisited local steps and non-ok server steps', () => {
    const items = [ok('account'), attention('github'), ok('agent')];
    expect(setupChecklistRemaining([], items)).toBe(3);
    expect(setupChecklistRemaining(['profile', 'first', 'github'], items)).toBe(0);
  });

  test('missing server items count as remaining', () => {
    expect(setupChecklistRemaining(['profile', 'first'], [attention('account')])).toBe(3);
  });
});
