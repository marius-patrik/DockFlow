/**
 * `explorer.incrementalNaming` resolved with the stock fallback
 * (.agents/requirements/vscode-workbench-chrome.md): `smart` sibling inference
 * (today's prefill), `simple` untitled/new-folder uniquified, or
 * `disabled` (empty prefill). Junk/missing values resolve to `smart`.
 */
export type IncrementalNaming = 'simple' | 'smart' | 'disabled';

export function resolveIncrementalNaming(value: unknown): IncrementalNaming {
  return value === 'simple' || value === 'disabled' ? value : 'smart';
}
