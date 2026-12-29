import { describe, expect, test } from 'bun:test';
import { createBellAnnouncer } from '../../../packages/client/src/lib/accessibility/create-bell-announcer';

function harness() {
  const announced: number[] = [];
  let flush: (() => void) | null = null;
  const announcer = createBellAnnouncer(
    (count) => announced.push(count),
    1500,
    (fn) => {
      flush = fn;
      return 1;
    },
    () => {
      flush = null;
    },
  );
  return { announced, announcer, flush: () => flush?.() };
}

describe('terminal bell announcer (UX §8, TODO row 43)', () => {
  test('first bell announces immediately, burst folds into one follow-up', () => {
    const { announced, announcer, flush } = harness();
    announcer.ring();
    announcer.ring();
    announcer.ring();
    expect(announced).toEqual([1]);
    flush();
    expect(announced).toEqual([1, 2]);
  });

  test('quiet window with no extra bells announces nothing more', () => {
    const { announced, announcer, flush } = harness();
    announcer.ring();
    flush();
    expect(announced).toEqual([1]);
    announcer.ring();
    expect(announced).toEqual([1, 1]);
  });

  test('dispose cancels the pending burst', () => {
    const { announced, announcer, flush } = harness();
    announcer.ring();
    announcer.ring();
    announcer.dispose();
    flush();
    expect(announced).toEqual([1]);
  });
});
