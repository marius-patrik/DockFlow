import { describe, expect, test } from 'bun:test';
import {
  defaultReturnAddress,
  normalizeMailingsUserInfo,
  resolveReturnAddress,
} from '../../../packages/client/src/lib/document/mailings-return-address';

const userInfo = {
  name: 'Ada Example',
  address: '12 Example Street\n010 01 Example City',
};

describe('document mailings return address', () => {
  test('defaults to user-info name plus mailing address', () => {
    expect(defaultReturnAddress(userInfo)).toEqual({
      address: 'Ada Example\n12 Example Street\n010 01 Example City',
      lines: ['Ada Example', '12 Example Street', '010 01 Example City'],
      source: 'user-info',
      issues: [],
    });
  });

  test('composes structured fields when no free-form address is set', () => {
    const result = defaultReturnAddress({
      name: 'Ada Example',
      company: 'Example s.r.o.',
      street: '12 Example Street',
      postalCode: '010 01',
      city: 'Example City',
      country: 'Exampleland',
    });
    expect(result.lines).toEqual([
      'Ada Example',
      'Example s.r.o.',
      '12 Example Street',
      '010 01 Example City',
      'Exampleland',
    ]);
  });

  test('does not repeat a name the address already starts with', () => {
    const result = defaultReturnAddress({
      name: 'Ada Example',
      address: 'ada example\n12 Example Street',
    });
    expect(result.lines).toEqual(['ada example', '12 Example Street']);
  });

  test('omit wins over explicit and user info', () => {
    expect(resolveReturnAddress({ omit: true, explicit: 'X', userInfo })).toEqual({
      address: '',
      lines: [],
      source: 'omitted',
      issues: [],
    });
  });

  test('explicit address wins over the user-info default', () => {
    const result = resolveReturnAddress({
      explicit: '  Other Sender \n\n 1 Other Road ',
      userInfo,
    });
    expect(result).toEqual({
      address: 'Other Sender\n1 Other Road',
      lines: ['Other Sender', '1 Other Road'],
      source: 'explicit',
      issues: [],
    });
  });

  test('an intentionally cleared explicit address is not replaced by the default', () => {
    expect(resolveReturnAddress({ explicit: '  ', userInfo })).toEqual({
      address: '',
      lines: [],
      source: 'explicit',
      issues: ['no-return-address'],
    });
  });

  test('absent explicit value falls back to user info', () => {
    expect(resolveReturnAddress({ userInfo }).source).toBe('user-info');
  });

  test('empty or junk user info names the problem', () => {
    expect(defaultReturnAddress(null)).toEqual({
      address: '',
      lines: [],
      source: 'none',
      issues: ['no-return-address'],
    });
    expect(defaultReturnAddress({ address: '12 Example Street' }).issues).toEqual([
      'missing-return-name',
    ]);
    expect(normalizeMailingsUserInfo({ name: 42, extra: 'drop me' })).toEqual({});
  });

  test('normalisation is idempotent and caps lines', () => {
    const once = normalizeMailingsUserInfo({
      name: '  Ada   Example ',
      address: Array.from({ length: 12 }, (_, i) => `Line ${i}`).join('\n'),
    });
    expect(normalizeMailingsUserInfo(once)).toEqual(once);
    expect(defaultReturnAddress(once).lines).toHaveLength(8);
  });
});
