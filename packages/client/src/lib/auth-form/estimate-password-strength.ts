const COMMON_PASSWORDS = new Set(
  'password 123456 12345678 123456789 qwerty abc123 football monkey letmein dragon master sunshine princess iloveyou admin welcome login passw0rd p@ssw0rd changeme secret dockflow'.split(
    ' ',
  ),
);

export interface PasswordStrengthEstimate {
  /** 0 (weak) – 3 (strong), for the four-segment meter. */
  score: 0 | 1 | 2 | 3;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
}

/**
 * Lightweight client-side strength estimate for the sign-up meter:
 * length first, then character variety; common passwords stay weak.
 * The server remains the authority on acceptance.
 */
export function estimatePasswordStrength(password: string): PasswordStrengthEstimate {
  if (!password || COMMON_PASSWORDS.has(password.toLowerCase())) {
    return { score: 0, label: 'Weak' };
  }
  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) =>
    pattern.test(password),
  ).length;
  if (variety >= 3) points += 1;
  if (variety === 4 && password.length >= 10) points += 1;
  if (/\s/.test(password.trim()) && password.trim().length >= 12) points += 1;
  const score = (points >= 5 ? 3 : points >= 4 ? 2 : points >= 2 ? 1 : 0) as 0 | 1 | 2 | 3;
  const label = (['Weak', 'Fair', 'Good', 'Strong'] as const)[score];
  return { score, label };
}
