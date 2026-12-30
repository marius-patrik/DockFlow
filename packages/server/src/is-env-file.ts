import path from 'node:path';

/** Secret-bearing files, hidden and refused like `.env` (everything
 * except the committed example): env files, runner/agent credential
 * files (`.credentials`, `.credentials_rsaparams`), `.netrc`, and
 * private-key material. Listing them invites a click/hover-prefetch
 * that can only fail — or worse, succeed. */
export function isEnvFile(relativePath: string): boolean {
  const base = path.posix.basename(relativePath).toLowerCase();
  if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') return true;
  if (base === '.credentials' || base.startsWith('.credentials_') || base === '.netrc') return true;
  if (/^id_(rsa|ed25519|ecdsa|dsa)$/.test(base)) return true;
  return /\.(pem|p12|pfx|keystore)$/.test(base);
}
