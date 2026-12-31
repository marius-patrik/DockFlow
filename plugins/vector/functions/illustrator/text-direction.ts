import { RTL_RANGES } from './i18n';

export function textDirection(text: string): 'ltr' | 'rtl' | 'mixed' {
  const rtl = (text.match(new RegExp(RTL_RANGES, 'g')) ?? []).length;
  const ltr = (text.match(/[A-Za-zÀ-ž]/g) ?? []).length;
  if (rtl > 0 && ltr > 0) return 'mixed';
  return rtl > 0 ? 'rtl' : 'ltr';
}
