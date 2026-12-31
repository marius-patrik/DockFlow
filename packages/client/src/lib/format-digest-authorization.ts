export function formatDigestAuthorization(parts: {
  username: string;
  realm: string;
  nonce: string;
  uri: string;
  response: string;
  qop: string | null;
  nc: string;
  cnonce: string;
  opaque: string | null;
  algorithm: string;
}): string {
  const quoted = (name: string, value: string) => `${name}="${value.replace(/"/g, '')}"`;
  const fields = [
    quoted('username', parts.username),
    quoted('realm', parts.realm),
    quoted('nonce', parts.nonce),
    quoted('uri', parts.uri),
    quoted('response', parts.response),
  ];
  if (parts.qop) {
    fields.push(`qop=${parts.qop}`, `nc=${parts.nc}`, quoted('cnonce', parts.cnonce));
  }
  if (parts.opaque) fields.push(quoted('opaque', parts.opaque));
  if (parts.algorithm && parts.algorithm !== 'MD5') fields.push(`algorithm=${parts.algorithm}`);
  return `Digest ${fields.join(', ')}`;
}
