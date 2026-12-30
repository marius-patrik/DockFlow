export interface TailscaleAccount {
  id: string;
  tailnet: string;
  account: string;
  current: boolean;
}

/**
 * `switch --list` prints a table: ID, Tailnet, Account; the active
 * profile is marked with `*`. Junk-tolerant: header/blank lines and
 * rows without at least an id are skipped, never throw.
 */
export function parseTailscaleAccounts(raw: string): TailscaleAccount[] {
  const accounts: TailscaleAccount[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || /^ID\b/i.test(trimmed)) continue;
    const current = trimmed.startsWith('*');
    const parts = trimmed
      .replace(/^\*\s*/, '')
      .split(/\s{2,}|\t+/)
      .filter(Boolean);
    const fallback = trimmed
      .replace(/^\*\s*/, '')
      .split(/\s+/)
      .filter(Boolean);
    const cols = parts.length >= 2 ? parts : fallback;
    if (!cols[0] || !/^[A-Za-z0-9_-]+$/.test(cols[0])) continue;
    accounts.push({
      id: cols[0],
      tailnet: cols[1] ?? '',
      account: cols.slice(2).join(' ') || (cols.length === 2 ? '' : ''),
      current,
    });
  }
  return accounts;
}
