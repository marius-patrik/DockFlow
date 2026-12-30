import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function clearWindowRule(match: string): void {
  setWindowsMeta({
    ...windowsMeta,
    rules: windowsMeta.rules.filter((rule) => rule.match !== match),
  });
  saveLayout();
}
