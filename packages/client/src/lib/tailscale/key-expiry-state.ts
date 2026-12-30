/** Node key expiry state for plain-language warnings. */
export function keyExpiryState(
  keyExpiry: string | null,
  now: Date = new Date(),
): { state: 'none' | 'ok' | 'soon' | 'expired'; daysLeft: number | null } {
  if (!keyExpiry) return { state: 'none', daysLeft: null };
  const expiry = Date.parse(keyExpiry);
  if (Number.isNaN(expiry)) return { state: 'none', daysLeft: null };
  const daysLeft = Math.floor((expiry - now.getTime()) / 86_400_000);
  if (daysLeft < 0) return { state: 'expired', daysLeft };
  if (daysLeft <= 14) return { state: 'soon', daysLeft };
  return { state: 'ok', daysLeft };
}
