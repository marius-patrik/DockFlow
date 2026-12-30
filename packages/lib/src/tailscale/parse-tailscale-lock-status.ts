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
