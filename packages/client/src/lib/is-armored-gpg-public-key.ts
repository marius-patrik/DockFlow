/** True for an armored PGP public key block (what GitHub accepts). */
export function isArmoredGpgPublicKey(raw: string): boolean {
  const value = raw.trim();
  return (
    value.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----') &&
    value.includes('-----END PGP PUBLIC KEY BLOCK-----') &&
    !value.includes('PRIVATE KEY')
  );
}
