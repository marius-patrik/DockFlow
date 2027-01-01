import { fieldNameTokens } from './field-name-tokens';
import type { InputAttributeDefaults, InputFieldIdentity } from './input-attribute-types';

/**
 * No capitalise / autocorrect / spellcheck: the value is an
 * identifier, not prose (UX phase 29).
 */
const TEXT_HYGIENE: InputAttributeDefaults = {
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
};

/**
 * name/id token sequences that name the user's own identity field,
 * mapped to the autocomplete token browsers understand. A field
 * that merely mentions the concept (`invite-email` — someone
 * else's address) is deliberately absent: it must not be offered
 * the user's own details.
 */
const IDENTITY_AUTOCOMPLETE: Record<string, string> = {
  email: 'email',
  'auth email': 'email',
  'login email': 'email',
  'account email': 'email',
  'your email': 'email',
  username: 'username',
  'user name': 'username',
  'auth username': 'username',
  'login username': 'username',
  // Bare `name` is absent on purpose: most name fields name an
  // object (workspace, playlist), not the user.
  'full name': 'name',
  'your name': 'name',
  phone: 'tel',
  'phone number': 'tel',
  tel: 'tel',
  mobile: 'tel',
  website: 'url',
  'home page': 'url',
  homepage: 'url',
};

/** Tokens marking a text field whose value is case-sensitive code. */
const CODE_LIKE_TOKENS = new Set([
  'password',
  'passphrase',
  'token',
  'secret',
  'otp',
  'totp',
  'username',
  'email',
  'url',
  'host',
  'hostname',
  'path',
  'branch',
  'slug',
  'key',
]);

/**
 * Attribute defaults for a field kind (UX phase 29,
 * .agents/requirements/ux-phase29.md). Type decides the keyboard; an
 * identity name/id earns its autocomplete token; code-like text
 * fields keep text hygiene even rendered as type="text"
 * (password reveal). Plain and non-text fields resolve empty —
 * stock behaviour exactly.
 */
export function resolveInputAttributes(field: InputFieldIdentity): InputAttributeDefaults {
  const type = (field.type ?? 'text').toLowerCase();
  const tokens = [...fieldNameTokens(field.name), ...fieldNameTokens(field.id)];
  const identity = IDENTITY_AUTOCOMPLETE[tokens.join(' ')];
  const defaults: InputAttributeDefaults = identity ? { autoComplete: identity } : {};

  switch (type) {
    case 'email':
      return { ...defaults, ...TEXT_HYGIENE, inputMode: 'email' };
    case 'url':
      return { ...defaults, ...TEXT_HYGIENE, inputMode: 'url' };
    case 'tel':
      return { ...defaults, inputMode: 'tel' };
    case 'search':
      return { ...defaults, inputMode: 'search', enterKeyHint: 'search', autoComplete: 'off' };
    case 'number':
      // decimal, not numeric: minus and the decimal point stay
      // reachable on touch keyboards.
      return { ...defaults, inputMode: 'decimal', autoComplete: 'off' };
    case 'password':
      // Autocomplete (current- vs new-password) stays the caller's
      // choice; only the text hygiene is universal.
      return { ...defaults, ...TEXT_HYGIENE };
    case 'text':
    case '':
      return tokens.some((token) => CODE_LIKE_TOKENS.has(token))
        ? { ...defaults, ...TEXT_HYGIENE }
        : defaults;
    default:
      return {};
  }
}
