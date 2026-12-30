/** Field identity the defaults resolver may look at (UX phase 29). */
export interface InputFieldIdentity {
  type?: string | undefined;
  name?: string | undefined;
  id?: string | undefined;
}

/**
 * Attribute defaults for one field kind. Every key is optional:
 * an absent key means "leave the browser/caller behaviour alone".
 * Callers spread these first and their own props after, so an
 * explicit attribute always wins over a default.
 */
export interface InputAttributeDefaults {
  inputMode?: 'decimal' | 'email' | 'search' | 'tel' | 'url';
  autoComplete?: string;
  autoCapitalize?: 'none';
  autoCorrect?: 'off';
  spellCheck?: false;
  enterKeyHint?: 'search';
}
