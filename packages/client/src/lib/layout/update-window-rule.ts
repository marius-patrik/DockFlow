import { replaceWindowRule } from '@/lib/window-manager/replace-window-rule';
import type { WindowRule } from '@/lib/window-manager/window-rules';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function updateWindowRule(originalMatch: string, rule: WindowRule): void {
  setWindowsMeta({
    ...windowsMeta,
    rules: replaceWindowRule(windowsMeta.rules, originalMatch, rule),
  });
  saveLayout();
}
