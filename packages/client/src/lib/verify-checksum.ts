export function verifyChecksum(
  actualSha256: string,
  expected: string | null | undefined,
): { status: 'match' | 'mismatch' | 'unknown'; actual: string; expected: string | null } {
  const actual = actualSha256.toLowerCase();
  const exp = expected?.trim().toLowerCase() || null;
  if (!exp) return { status: 'unknown', actual, expected: null };
  return { status: exp === actual ? 'match' : 'mismatch', actual, expected: exp };
}
