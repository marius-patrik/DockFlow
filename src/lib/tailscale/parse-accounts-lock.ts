/** Parsers for `tailscale switch --list` and `tailscale lock status` (slice 4). */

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

export interface TailscaleLockStatus {
  /** null when the CLI/daemon does not report lock state. */
  enabled: boolean | null;
  /** This node's key needs signing by a trusted key. */
  needsSignature: boolean;
  trustedKeys: number | null;
  raw: string;
}

/** Parse `tailscale lock status` text; unknown output stays honest. */
export function parseTailscaleLockStatus(raw: string): TailscaleLockStatus {
  const text = raw.trim();
  const lower = text.toLowerCase();
  let enabled: boolean | null = null;
  if (
    /tailnet lock is (disabled|off|not enabled)\b/.test(lower) ||
    /not (using|enabled).*tailnet lock/.test(lower)
  )
    enabled = false;
  else if (/tailnet lock is (enabled|on)\b/.test(lower)) enabled = true;
  const trusted = lower.match(/(\d+)\s+trusted (?:signing )?keys?/);
  return {
    enabled,
    needsSignature:
      /needs? (to be )?signed|awaiting signature|not signed|signature (is )?required/.test(lower),
    trustedKeys: trusted ? Number(trusted[1]) : null,
    raw: text.slice(0, 2000),
  };
}

/**
 * Advertised subnet routes split by admin-console approval: a route is
 * approved when it appears in the self node's AllowedIPs (or
 * PrimaryRoutes) in `status --json`.
 */
export function routeApproval(
  advertised: string[],
  allowedIps: string[],
  primaryRoutes: string[] = [],
): { approvedRoutes: string[]; pendingRoutes: string[] } {
  const approved = new Set([...allowedIps, ...primaryRoutes]);
  return {
    approvedRoutes: advertised.filter((r) => approved.has(r)),
    pendingRoutes: advertised.filter((r) => !approved.has(r)),
  };
}
