import { describe, expect, test } from 'bun:test';
import { omitUndefined } from '../../../packages/client/src/lib/omit-undefined';

describe('omitUndefined', () => {
  test('drops undefined-valued keys, keeps everything else', () => {
    expect(
      omitUndefined({ owner: 'a', body: undefined, draft: false, labels: [], note: null }),
    ).toEqual({ owner: 'a', draft: false, labels: [], note: null });
  });

  test('does not mutate the input and is shallow', () => {
    const nested = { secret: undefined };
    const input = { nested, body: undefined };
    const result = omitUndefined(input);
    expect(input).toEqual({ nested, body: undefined });
    expect(result.nested).toBe(nested);
    expect('body' in result).toBe(false);
  });
});
