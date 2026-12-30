import type { LanguageShare } from '@dockflow/lib/github-code';

/** Language byte counts → sorted shares; tiny tails fold into "Other". */
export function languageShares(languages: Record<string, number>, maxEntries = 8): LanguageShare[] {
  const entries = Object.entries(languages)
    .filter(([, bytes]) => bytes > 0)
    .sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (total === 0) return [];
  const head = entries.slice(0, maxEntries);
  const tailBytes = entries.slice(maxEntries).reduce((sum, [, bytes]) => sum + bytes, 0);
  const shares = head.map(([name, bytes]) => ({
    name,
    bytes,
    percent: Math.round((bytes / total) * 1000) / 10,
  }));
  if (tailBytes > 0) {
    shares.push({
      name: 'Other',
      bytes: tailBytes,
      percent: Math.round((tailBytes / total) * 1000) / 10,
    });
  }
  return shares;
}
