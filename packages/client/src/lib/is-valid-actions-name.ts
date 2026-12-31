/** GitHub Actions secret/variable name rule (shared with repo scope). */
export function isValidActionsName(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !/^GITHUB_/i.test(name) && name.length <= 100;
}
