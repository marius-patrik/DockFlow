import { describe, expect, test } from 'bun:test';
import { fieldNameTokens } from '../../../packages/client/src/lib/input-attributes/field-name-tokens';
import { resolveInputAttributes } from '../../../packages/client/src/lib/input-attributes/resolve-input-attributes';

const HYGIENE = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const;

describe('fieldNameTokens', () => {
  test('separators and camelCase split the same way', () => {
    expect(fieldNameTokens('auth-email')).toEqual(['auth', 'email']);
    expect(fieldNameTokens('authEmail')).toEqual(['auth', 'email']);
    expect(fieldNameTokens('user_name')).toEqual(['user', 'name']);
    expect(fieldNameTokens(undefined)).toEqual([]);
    expect(fieldNameTokens('')).toEqual([]);
  });
});

describe('resolveInputAttributes — by type', () => {
  test('email and url get their keyboard plus text hygiene', () => {
    expect(resolveInputAttributes({ type: 'email' })).toEqual({
      ...HYGIENE,
      inputMode: 'email',
    });
    expect(resolveInputAttributes({ type: 'url' })).toEqual({ ...HYGIENE, inputMode: 'url' });
  });

  test('tel, search and number get their keyboard', () => {
    expect(resolveInputAttributes({ type: 'tel' })).toEqual({ inputMode: 'tel' });
    expect(resolveInputAttributes({ type: 'search' })).toEqual({
      inputMode: 'search',
      enterKeyHint: 'search',
      autoComplete: 'off',
    });
    // decimal keeps minus and the decimal point reachable.
    expect(resolveInputAttributes({ type: 'number' })).toEqual({
      inputMode: 'decimal',
      autoComplete: 'off',
    });
  });

  test('password gets hygiene only; autocomplete stays the caller choice', () => {
    expect(resolveInputAttributes({ type: 'password', id: 'auth-password' })).toEqual(HYGIENE);
  });

  test('type matching is case-insensitive', () => {
    expect(resolveInputAttributes({ type: 'EMAIL' }).inputMode).toBe('email');
  });
});

describe('resolveInputAttributes — identity hints', () => {
  test('own identity fields earn their autocomplete token', () => {
    expect(resolveInputAttributes({ type: 'email', id: 'auth-email' }).autoComplete).toBe('email');
    expect(resolveInputAttributes({ name: 'username' }).autoComplete).toBe('username');
    expect(resolveInputAttributes({ id: 'full-name' }).autoComplete).toBe('name');
    expect(resolveInputAttributes({ id: 'phone-number' }).autoComplete).toBe('tel');
    expect(resolveInputAttributes({ name: 'website' }).autoComplete).toBe('url');
  });

  test('mention-only fields are not offered the user details', () => {
    expect(resolveInputAttributes({ type: 'email', id: 'invite-email' }).autoComplete).toBe(
      undefined,
    );
    expect(resolveInputAttributes({ id: 'workspace-name' }).autoComplete).toBe(undefined);
    expect(resolveInputAttributes({ name: 'name' }).autoComplete).toBe(undefined);
  });
});

describe('resolveInputAttributes — code-like text fields', () => {
  test('password reveal (type text) keeps text hygiene', () => {
    expect(resolveInputAttributes({ type: 'text', id: 'auth-password' })).toEqual(HYGIENE);
  });

  test('tokens, hosts, branches and usernames are never prose', () => {
    for (const id of ['api-token', 'ssh-hostname', 'branch-name', 'username', 'otp-code']) {
      expect(resolveInputAttributes({ id })).toMatchObject(HYGIENE);
    }
  });

  test('plain text and non-text types resolve empty (stock)', () => {
    expect(resolveInputAttributes({ id: 'document-title' })).toEqual({});
    expect(resolveInputAttributes({})).toEqual({});
    for (const type of ['checkbox', 'radio', 'file', 'range', 'color', 'date', 'hidden']) {
      expect(resolveInputAttributes({ type, id: 'auth-email' })).toEqual({});
    }
  });
});
