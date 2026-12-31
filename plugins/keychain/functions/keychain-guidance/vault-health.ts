import { passwordStrength } from '../keychain-crypto/password-strength';

/** Watchtower-style vault health summary (TODO row 65). */

export interface VaultHealthLogin {
  id: string;
  password: string;
  hasTotp: boolean;
  trashed: boolean;
}

export interface VaultHealth {
  logins: number;
  weak: number;
  reused: number;
  breached: number;
  withoutTotp: number;
  /** 0–100; 100 when every login is strong, unique, unbreached, with TOTP. */
  score: number;
  level: 'empty' | 'good' | 'attention' | 'critical';
}

/**
 * Summarise login health from decrypted payloads already in memory.
 * Nothing leaves the device: strength and reuse are computed locally,
 * breach counts come from the existing opt-in HIBP check results.
 * Trashed logins and empty passwords never count against the score.
 */
export function vaultHealth(
  logins: VaultHealthLogin[],
  breachCounts: Record<string, number>,
): VaultHealth {
  const active = logins.filter((login) => !login.trashed && login.password.length > 0);
  if (active.length === 0) {
    return {
      logins: 0,
      weak: 0,
      reused: 0,
      breached: 0,
      withoutTotp: 0,
      score: 100,
      level: 'empty',
    };
  }
  const byPassword = new Map<string, number>();
  for (const login of active)
    byPassword.set(login.password, (byPassword.get(login.password) ?? 0) + 1);
  let weak = 0;
  let reused = 0;
  let breached = 0;
  let withoutTotp = 0;
  for (const login of active) {
    if (passwordStrength(login.password).score <= 1) weak += 1;
    if ((byPassword.get(login.password) ?? 0) > 1) reused += 1;
    if ((breachCounts[login.id] ?? 0) > 0) breached += 1;
    if (!login.hasTotp) withoutTotp += 1;
  }
  const penalty = (breached * 40 + reused * 25 + weak * 20 + withoutTotp * 5) / active.length;
  const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  const level = breached > 0 || score < 50 ? 'critical' : score < 100 ? 'attention' : 'good';
  return { logins: active.length, weak, reused, breached, withoutTotp, score, level };
}
