import { describe, expect, test } from 'bun:test';
import {
  MAX_RETURN_ADDRESS_LINES,
  normalizeMailingUserInfo,
  rememberReturnAddress,
  resolveReturnAddress,
  returnAddressLines,
  returnAddressProblems,
} from '../../../packages/client/src/lib/document/mailings-return-address';

const userInfo = {
  name: 'Eva Nováková',
  company: 'Novák s.r.o.',
  address1: 'Hlavní 12',
  city: 'Hradec Králové',
  postalCode: '500 02',
  country: 'Česko',
};

describe('document mailings return address default', () => {
  test('defaults from structured user info, name first', () => {
    const resolved = resolveReturnAddress({ userInfo });
    expect(resolved.source).toBe('user-info');
    expect(resolved.lines).toEqual([
      'Eva Nováková',
      'Novák s.r.o.',
      'Hlavní 12',
      '500 02 Hradec Králové',
    ]);
    expect(resolved.text).toBe(resolved.lines.join('\n'));
  });

  test('company and country are adjustable lines', () => {
    const info = normalizeMailingUserInfo(userInfo);
    expect(returnAddressLines(info, { includeCompany: false })).toEqual([
      'Eva Nováková',
      'Hlavní 12',
      '500 02 Hradec Králové',
    ]);
    expect(returnAddressLines(info, { includeCountry: true }).at(-1)).toBe('Česko');
  });

  test('free-text mailing address is used as typed when no structured parts', () => {
    const resolved = resolveReturnAddress({
      userInfo: { name: 'Eva Nováková', mailingAddress: 'Hlavní 12\n500 02 Hradec Králové' },
    });
    expect(resolved.lines).toEqual(['Eva Nováková', 'Hlavní 12', '500 02 Hradec Králové']);
  });

  test('name already opening the free-text block is not duplicated', () => {
    const resolved = resolveReturnAddress({
      userInfo: { name: 'eva nováková', address: 'Eva Nováková\nHlavní 12' },
    });
    expect(resolved.lines).toEqual(['eva nováková', 'Hlavní 12']);
  });

  test('precedence: omit > override > saved default > user info > none', () => {
    const savedDefault = 'Saved Sender\nVedlejší 3';
    expect(resolveReturnAddress({ userInfo, savedDefault }).source).toBe('saved-default');
    expect(
      resolveReturnAddress({ userInfo, savedDefault, override: 'Typed\nJiná 1' }),
    ).toMatchObject({ source: 'override', lines: ['Typed', 'Jiná 1'] });
    expect(resolveReturnAddress({ userInfo, savedDefault, override: 'Typed', omit: true })).toEqual(
      { lines: [], text: '', source: 'omit' },
    );
    expect(resolveReturnAddress({})).toEqual({ lines: [], text: '', source: 'none' });
    // A blank override is untouched, so the default still applies.
    expect(resolveReturnAddress({ userInfo, override: '  \n ' }).source).toBe('user-info');
  });

  test('remembering an edited address only happens on request', () => {
    expect(rememberReturnAddress('Old\nA 1', 'New\nB 2', true)).toBe('New\nB 2');
    expect(rememberReturnAddress('Old\nA 1', 'New\nB 2', false)).toBe('Old\nA 1');
    expect(rememberReturnAddress('Old\nA 1', '   ', true)).toBe('Old\nA 1');
  });

  test('normalisation is junk-tolerant, capped and idempotent', () => {
    const messy = {
      name: '  Eva   Nováková ',
      company: 42,
      mailingAddress: Array.from({ length: 20 }, (_, i) => `Line ${i}`).join('\n'),
      extra: 'dropped',
    };
    const once = normalizeMailingUserInfo(messy);
    expect(once.name).toBe('Eva Nováková');
    expect(once.company).toBe('');
    expect(once.mailingAddress.split('\n')).toHaveLength(MAX_RETURN_ADDRESS_LINES);
    expect(normalizeMailingUserInfo(once)).toEqual(once);
    expect(normalizeMailingUserInfo(null).name).toBe('');
  });

  test('problems name the gap in an unusable return address', () => {
    expect(returnAddressProblems([])).toEqual(['missing-return-address']);
    expect(returnAddressProblems(['Eva Nováková'])).toEqual(['missing-address-lines']);
    expect(returnAddressProblems(['Eva Nováková', 'Hlavní 12'])).toEqual([]);
  });
});
