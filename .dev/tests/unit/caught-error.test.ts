import { describe, expect, test } from 'bun:test';
import { fireAndForget } from '../../../packages/client/src/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '../../../packages/client/src/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '../../../packages/client/src/lib/caught-error/report-caught-error';

/**
 * PLAN row 65: silent-catch / fire-and-forget triage. Reported
 * errors stay visible with context, ignored errors carry their
 * reason at the call site, and fire-and-forget work runs to
 * completion with rejections reported instead of unhandled.
 */
describe('caught-error triage (row 65)', () => {
  test('reportCaughtError surfaces context and the error', () => {
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => warnings.push(args);
    try {
      const error = new Error('quota');
      reportCaughtError('write scoped mirror dockflow-zen', error);
      expect(warnings).toEqual([['[dockflow] write scoped mirror dockflow-zen', error]]);
    } finally {
      console.warn = originalWarn;
    }
  });

  test('ignoreCaughtError accepts any error with its reason and stays quiet', () => {
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => warnings.push(args);
    try {
      expect(
        ignoreCaughtError('zen fullscreen', new Error('denied'), 'browser may deny fullscreen'),
      ).toBeUndefined();
      expect(ignoreCaughtError('parse prefs', 'junk', 'defaults apply')).toBeUndefined();
      expect(warnings).toEqual([]);
    } finally {
      console.warn = originalWarn;
    }
  });

  test('fireAndForget runs the work and reports a rejection with context', async () => {
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => warnings.push(args);
    try {
      let ran = false;
      fireAndForget(
        'background sync',
        (async () => {
          ran = true;
        })(),
      );
      fireAndForget('sync handler', undefined);
      const error = new Error('offline');
      fireAndForget('background sync', Promise.reject(error));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(ran).toBe(true);
      expect(warnings).toEqual([['[dockflow] background sync', error]]);
    } finally {
      console.warn = originalWarn;
    }
  });
});
