import { describe, expect, test } from 'bun:test';
import { findTestWeakening } from '../../scripts/find-test-weakening';

describe('findTestWeakening', () => {
  test('catches an added skip, retry and tautological assertion', () => {
    const diff = [
      "+test.skip('flaky', () => {});",
      '+const config = { retry: 3 };',
      '+expect(true).toBe(true);',
    ].join('\n');
    expect(findTestWeakening(diff)).toEqual([
      "skip added: test.skip('flaky', () => {});",
      'retry added: const config = { retry: 3 };',
      'tautological assertion: expect(true).toBe(true);',
    ]);
  });

  test('honest test additions pass, including fixture strings mentioning skips', () => {
    const diff = [
      "+test('renders', () => { expect(render()).toBe('ok'); });",
      '+const preview = "it.skip(\'later\', () => {})";',
      '+const timeout = { timeout: 3000 };',
    ].join('\n');
    expect(findTestWeakening(diff)).toEqual([]);
  });

  test('a quarantine-registered skip is allowed, retry still blocks', () => {
    const diff = ["+test.skip('flaky', () => {});", '+retries: 2,'].join('\n');
    expect(findTestWeakening(diff, { allowSkip: true })).toEqual(['retry added: retries: 2,']);
  });

  test('removed lines and file headers are not findings', () => {
    const diff = ['+++ b/.dev/tests/unit/x.test.ts', "-test.skip('old', () => {});"].join('\n');
    expect(findTestWeakening(diff)).toEqual([]);
  });
});
