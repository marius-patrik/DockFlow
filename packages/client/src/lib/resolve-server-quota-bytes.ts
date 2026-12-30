/**
 * Effective server quota: the smallest configured cap wins, so a per-account
 * setting can tighten but never loosen an account or host cap. Absent/null
 * means that layer sets no cap; a present cap must be positive (unlimited
 * is expressed as null, never 0).
 */
export function resolveServerQuotaBytes(input: {
  settingBytes?: number | null | undefined;
  accountQuotaBytes?: number | null | undefined;
  hostCapBytes?: number | null | undefined;
}): { quotaBytes: number | null; limiting: 'setting' | 'account' | 'host' | null } {
  const layers = [
    ['setting', input.settingBytes],
    ['account', input.accountQuotaBytes],
    ['host', input.hostCapBytes],
  ] as const;
  let quotaBytes: number | null = null;
  let limiting: 'setting' | 'account' | 'host' | null = null;
  for (const [name, value] of layers) {
    if (value === null || value === undefined) continue;
    if (!Number.isFinite(value) || value <= 0)
      throw new RangeError(`${name} quota must be > 0 bytes, or null for no cap`);
    if (quotaBytes === null || value < quotaBytes) {
      quotaBytes = value;
      limiting = name;
    }
  }
  return { quotaBytes, limiting };
}
