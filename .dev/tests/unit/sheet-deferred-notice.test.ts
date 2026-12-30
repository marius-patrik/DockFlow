import { describe, expect, test } from 'bun:test';
import { createDeferredNotice } from '@dockflow/plugin-sheet/functions/create-deferred-notice';

describe('createDeferredNotice', () => {
  test('render-time calls notify once, after the render commit', () => {
    const scheduled: Array<() => void> = [];
    let notices = 0;
    const notice = createDeferredNotice(
      () => notices++,
      (run) => scheduled.push(run),
    );
    // Four sidebar sections reading a failing snapshot in one render.
    notice();
    notice();
    notice();
    notice();
    expect(notices).toBe(0);
    expect(scheduled).toHaveLength(1);
    scheduled[0]?.();
    expect(notices).toBe(1);
  });

  test('a later failure notifies again', () => {
    const scheduled: Array<() => void> = [];
    let notices = 0;
    const notice = createDeferredNotice(
      () => notices++,
      (run) => scheduled.push(run),
    );
    notice();
    scheduled.shift()?.();
    notice();
    scheduled.shift()?.();
    expect(notices).toBe(2);
  });
});
