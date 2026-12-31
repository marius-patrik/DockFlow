import { ZxcvbnFactory } from '@zxcvbn-ts/core';

const zxcvbn = new ZxcvbnFactory();

/**
 * Small embedded denylist: @zxcvbn-ts/core ships without language
 * dictionaries (those are separate packages), so on its own it rates
 * "password" as merely weak-ish. Cap the score for known-common passwords.
 */
const COMMON_PASSWORDS = new Set(
  'password 123456 123456789 12345 qwerty password1 12345678 111111 123123 1234567890 1234567 qwerty123 000000 1q2w3e4r aa123456 abc123 password123 iloveyou 1q2w3e4r5t qwertyuiop football monkey dragon master sunshine princess letmein shadow superman michael ninja mustang password123456 charlie jordan taylor computer michelle jessica pepper 1111 zxcvbn 123321 qwerty1 123qwe qazwsx 654321 7777777 123456a starwars whatever freedom trustno1 baseball soccer hockey killer george crazy pepper1 ginger marlboro diamond golden silver copper bronze ironman batman login admin welcome hello secret passw0rd p@ssw0rd changeme default guest user test demo root toor alpine ubuntu debian'.split(
    ' ',
  ),
);

export interface PasswordStrength {
  /** 0 (very weak) – 4 (very strong), zxcvbn scale. */
  score: number;
  guessesLog10: number;
  warning: string;
  suggestions: string[];
}

export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, guessesLog10: 0, warning: '', suggestions: [] };
  const result = zxcvbn.check(password);
  let score = result.score;
  let warning = result.feedback.warning ?? '';
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    score = 0;
    warning = 'This is a very common password.';
  }
  return {
    score,
    guessesLog10: result.guessesLog10,
    warning,
    suggestions: result.feedback.suggestions ?? [],
  };
}
