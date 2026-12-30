/**
 * Validate the shape of a pasted GitHub personal access token before
 * it is sent anywhere: fine-grained (`github_pat_…`), classic OAuth
 * style (`ghp_…` and siblings), or a legacy 40-hex classic token.
 * Shape only — the server confirms the token against GET /user.
 */
export function normalizeGithubPat(raw: string): string {
  const token = raw.trim();
  if (!token) throw new Error('Paste your personal access token.');
  if (/\s/.test(token)) throw new Error('Tokens contain no spaces — check the paste.');
  const fineGrained = /^github_pat_[A-Za-z0-9_]{20,}$/.test(token);
  const classicPrefixed = /^gh[pousr]_[A-Za-z0-9]{20,}$/.test(token);
  const legacyHex = /^[0-9a-f]{40}$/i.test(token);
  if (!fineGrained && !classicPrefixed && !legacyHex) {
    throw new Error('That does not look like a GitHub token (expected github_pat_… or ghp_…).');
  }
  return token;
}
