import { upsertWindowRule } from '@/lib/window-manager/upsert-window-rule';
import type { WindowRule } from '@/lib/window-manager/window-rules';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function setWindowRule(rule: WindowRule): void {
  setWindowsMeta({ ...windowsMeta, rules: upsertWindowRule(windowsMeta.rules, rule) });
  saveLayout();
}
