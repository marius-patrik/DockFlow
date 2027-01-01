/**
 * `git.autofetchPeriod` (.agents/requirements/vscode-settings-batch2.md):
 * seconds between silent fetches while the Source Control panel is
 * mounted and `git.autofetch` is on. Clamped to 30–3600 s so a typo
 * cannot hammer the remote; junk resolves to VS Code's 180 s.
 */
export function resolveAutofetchPeriodMs(value: unknown): number {
  const seconds = typeof value === 'number' && Number.isFinite(value) ? value : 180;
  return Math.min(3600, Math.max(30, Math.round(seconds))) * 1000;
}
