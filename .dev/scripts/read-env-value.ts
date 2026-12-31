/**
 * Read one KEY=value from env-file text (quotes stripped), or null.
 * The last occurrence wins, matching env loaders, so rollback reads
 * the DATABASE_URL that was actually in effect from a backup that
 * carries duplicate lines.
 */
export function readEnvValue(text: string, key: string): string | null {
  const matches = [...text.matchAll(new RegExp(`^${key}=(.*)$`, 'gm'))];
  const match = matches[matches.length - 1];
  if (!match) return null;
  const raw = (match[1] ?? '').trim();
  if (raw.startsWith('"') && raw.endsWith('"')) {
    try {
      return JSON.parse(raw) as string;
    } catch {
      return raw.slice(1, -1);
    }
  }
  return raw || null;
}
