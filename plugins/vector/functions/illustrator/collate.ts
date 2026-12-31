import { bcp47 } from './bcp47';
import type { VectorLocale } from './i18n';

export function collate(names: string[], locale: VectorLocale): string[] {
  const collator = new Intl.Collator(bcp47(locale), { numeric: true, sensitivity: 'base' });
  return [...names].sort(collator.compare);
}
