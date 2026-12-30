/**
 * Normalise a pasted service key: surrounding whitespace (the usual
 * paste artefact) is trimmed; anything with inner whitespace or an
 * implausible length is rejected with the reason, so the form can
 * show it inline instead of storing a key that will fail later.
 */
export function normalizeServiceKeyValue(raw: string): string {
  const value = raw.trim();
  if (value.length < 8) throw new Error('That key looks too short — paste the full key.');
  if (value.length > 512) throw new Error('That key is too long to be an API key.');
  if (/\s/.test(value)) throw new Error('API keys contain no spaces — check the paste.');
  return value;
}
