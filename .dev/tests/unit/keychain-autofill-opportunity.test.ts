import { describe, expect, test } from 'bun:test';
import { autofillFieldSpecs } from '@dockflow/plugin-keychain/functions/keychain-guidance/autofill-field-specs';
import {
  autofillPromptFor,
  type OpportunityField,
} from '@dockflow/plugin-keychain/functions/keychain-guidance/autofill-prompt-for';

const field = (partial: Partial<OpportunityField>): OpportunityField => ({
  type: 'text',
  name: '',
  id: '',
  autocomplete: '',
  ...partial,
});

const loginForm = [
  field({ type: 'email', name: 'email', id: 'login-email', autocomplete: 'username' }),
  field({
    type: 'password',
    name: 'password',
    id: 'login-password',
    autocomplete: 'current-password',
  }),
];

const matches = [
  { id: 'a', title: 'Example', username: 'user@example.com' },
  { id: 'b', title: 'Example work', username: 'work@example.com' },
];

describe('autofillPromptFor', () => {
  test('offers the best match naming item, username and site, counting the rest', () => {
    const prompt = autofillPromptFor({
      host: 'example.com',
      fields: loginForm,
      matches,
      dismissedHosts: new Set(),
    });
    expect(prompt?.item).toEqual(matches[0]);
    expect(prompt?.host).toBe('example.com');
    expect(prompt?.otherCount).toBe(1);
    expect(prompt?.usernameField?.id).toBe('login-email');
    expect(prompt?.passwordField.id).toBe('login-password');
  });

  test('a password-only form still prompts, filling just the password', () => {
    const prompt = autofillPromptFor({
      host: 'example.com',
      fields: [field({ type: 'password', autocomplete: 'current-password' })],
      matches,
      dismissedHosts: new Set(),
    });
    expect(prompt?.usernameField).toBeNull();
    expect(prompt && autofillFieldSpecs(prompt, 'user@example.com', 'secret')).toEqual([
      { autocomplete: 'current-password', type: 'password', value: 'secret' },
    ]);
  });

  test('approved prompt writes username and password to the exact fields', () => {
    const prompt = autofillPromptFor({
      host: 'example.com',
      fields: loginForm,
      matches,
      dismissedHosts: new Set(),
    });
    expect(prompt && autofillFieldSpecs(prompt, 'user@example.com', 'secret')).toEqual([
      {
        selector: '#login-email',
        autocomplete: 'username',
        name: 'email',
        type: 'email',
        value: 'user@example.com',
      },
      {
        selector: '#login-password',
        autocomplete: 'current-password',
        name: 'password',
        type: 'password',
        value: 'secret',
      },
    ]);
  });

  test('dismissed host and matchless or passwordless forms offer nothing', () => {
    expect(
      autofillPromptFor({
        host: 'example.com',
        fields: loginForm,
        matches,
        dismissedHosts: new Set(['example.com']),
      }),
    ).toBeNull();
    expect(
      autofillPromptFor({
        host: 'example.com',
        fields: loginForm,
        matches: [],
        dismissedHosts: new Set(),
      }),
    ).toBeNull();
    expect(
      autofillPromptFor({
        host: 'example.com',
        fields: [field({ type: 'search', name: 'q' })],
        matches,
        dismissedHosts: new Set(),
      }),
    ).toBeNull();
  });
});
