/**
 * `workbench.treeExpandMode` resolved with the stock fallback
 * (.agents/requirements/vscode-workbench-chrome.md): folders expand on single
 * click (today) or only on double click / twistie click. Junk/missing
 * values resolve to `singleClick`.
 */
export type TreeExpandMode = 'singleClick' | 'doubleClick';

export function resolveTreeExpandMode(value: unknown): TreeExpandMode {
  return value === 'doubleClick' ? 'doubleClick' : 'singleClick';
}
