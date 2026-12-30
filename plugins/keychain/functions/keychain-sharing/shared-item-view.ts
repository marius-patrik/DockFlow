/**
 * Recipient-side view of a redeemed keychain share: the sealed JSON is
 * `{ title, username, urls, type, payload }` (record metadata the
 * recipient needs to use the secret, plus the item payload). Shares
 * sealed before metadata was included are the bare payload object and
 * still open. Fields flatten to labelled strings for display; nested
 * key material objects (passkey JWKs) never render as text.
 */

export interface SharedItemView {
  title: string | null;
  username: string | null;
  urls: string[];
  fields: { label: string; value: string; secret: boolean }[];
}

const SECRET_KEYS = new Set([
  'password',
  'secret',
  'cvc',
  'pin',
  'passphrase',
  'body',
  'credentialId',
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function sharedItemView(plainJson: string): SharedItemView {
  const parsed: unknown = JSON.parse(plainJson);
  const root = asRecord(parsed) ?? {};
  const payload = asRecord(root.payload) ?? root;
  const fields: SharedItemView['fields'] = [];
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === 'string' && value !== '') {
      fields.push({ label: key, value, secret: SECRET_KEYS.has(key) });
    } else if (key === 'totp') {
      const totp = asRecord(value);
      if (totp && typeof totp.secret === 'string' && totp.secret !== '') {
        fields.push({ label: 'totpSecret', value: totp.secret, secret: true });
      }
    }
  }
  return {
    title: typeof root.title === 'string' ? root.title : null,
    username: typeof root.username === 'string' && root.username !== '' ? root.username : null,
    urls: Array.isArray(root.urls)
      ? root.urls.filter((url): url is string => typeof url === 'string')
      : [],
    fields,
  };
}
