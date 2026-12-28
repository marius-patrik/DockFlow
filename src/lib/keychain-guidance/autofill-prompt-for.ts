/**
 * Autofill opportunity prompt (TODO row 65): when a proxied page focuses
 * a login field, inject.js reports the form fields; this decides whether
 * the vault offers a fill and exactly which fields it would write.
 * The prompt names the item, username and site before any secret moves;
 * dismissing it suppresses the host for the rest of the session.
 */

export interface OpportunityField {
  type: string;
  name: string;
  id: string;
  autocomplete: string;
}

export interface AutofillMatch {
  id: string;
  title: string;
  username: string;
}

export interface AutofillPrompt {
  item: AutofillMatch;
  host: string;
  /** Further matching logins beyond the offered one. */
  otherCount: number;
  usernameField: OpportunityField | null;
  passwordField: OpportunityField;
}

function isPasswordField(field: OpportunityField): boolean {
  return field.type === 'password' || field.autocomplete === 'current-password';
}

function isUsernameField(field: OpportunityField): boolean {
  return (
    field.autocomplete === 'username' || field.autocomplete === 'email' || field.type === 'email'
  );
}

/**
 * The prompt to show for a focused login form, or null when there is
 * nothing safe to offer: no password field (a lone username box is not
 * a login), no matching login, or the host was dismissed this session.
 * `matches` arrives best-first from matchLoginsForHost.
 */
export function autofillPromptFor(input: {
  host: string;
  fields: OpportunityField[];
  matches: AutofillMatch[];
  dismissedHosts: ReadonlySet<string>;
}): AutofillPrompt | null {
  const { host, fields, matches, dismissedHosts } = input;
  if (!host || dismissedHosts.has(host)) return null;
  const [item, ...rest] = matches;
  if (!item) return null;
  const passwordIndex = fields.findIndex(isPasswordField);
  if (passwordIndex < 0) return null;
  const passwordField = fields[passwordIndex] as OpportunityField;
  const before = fields.slice(0, passwordIndex);
  const usernameField =
    before.find(isUsernameField) ??
    [...before].reverse().find((field) => field.type === 'text' || field.type === '') ??
    null;
  return { item, host, otherCount: rest.length, usernameField, passwordField };
}
