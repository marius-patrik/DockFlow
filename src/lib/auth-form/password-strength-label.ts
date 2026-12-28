import type { PasswordStrengthEstimate } from './estimate-password-strength';

/**
 * Maps a zxcvbn score (0–4) onto the four-segment meter estimate
 * (0–3 + label) the sign-up form renders.
 */
export function passwordStrengthLabel(zxcvbnScore: number): PasswordStrengthEstimate {
  const clamped = Math.max(0, Math.min(4, Math.floor(zxcvbnScore) || 0));
  const score = Math.min(clamped, 3) as 0 | 1 | 2 | 3;
  const label = (['Weak', 'Fair', 'Good', 'Strong'] as const)[score];
  return { score, label };
}
