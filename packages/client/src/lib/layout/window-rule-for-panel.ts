import { matchWindowRule } from '@/lib/window-manager/match-window-rule';
import type { WindowRule } from '@/lib/window-manager/window-rules';
import { windowsMeta } from './set-windows-meta';

export function windowRuleForPanel(id: string): WindowRule | null {
  return matchWindowRule(windowsMeta.rules, id);
}
