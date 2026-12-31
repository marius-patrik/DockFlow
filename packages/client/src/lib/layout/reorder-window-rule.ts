import { moveWindowRule } from '@/lib/window-manager/move-window-rule';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function reorderWindowRule(match: string, delta: -1 | 1): void {
  setWindowsMeta({ ...windowsMeta, rules: moveWindowRule(windowsMeta.rules, match, delta) });
  saveLayout();
}
