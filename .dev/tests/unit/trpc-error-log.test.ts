import { describe, expect, test } from 'bun:test';
import { trpcErrorLogLine } from '../../../packages/server/src/trpc-error-log';

describe('trpcErrorLogLine', () => {
  test('names the procedure, type and cause for internal errors', () => {
    expect(
      trpcErrorLogLine({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'relation "user_settings" does not exist',
        path: 'settings.get',
        type: 'query',
      }),
    ).toBe('tRPC query settings.get failed: relation "user_settings" does not exist');
  });

  test('collapses whitespace and caps the message', () => {
    const line = trpcErrorLogLine({
      code: 'INTERNAL_SERVER_ERROR',
      message: `boom\n  ${'x'.repeat(400)}`,
      path: undefined,
      type: 'mutation',
    });
    expect(line).toStartWith('tRPC mutation <unknown> failed: boom ');
    expect(line?.length).toBeLessThanOrEqual('tRPC mutation <unknown> failed: '.length + 300);
  });

  test('expected client errors stay out of the server error log', () => {
    for (const code of ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'BAD_REQUEST']) {
      expect(
        trpcErrorLogLine({ code, message: 'nope', path: 'settings.get', type: 'query' }),
      ).toBeUndefined();
    }
  });
});
