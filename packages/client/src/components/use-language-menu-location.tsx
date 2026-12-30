import { useSetting } from '@/lib/settings';
import type { LanguageMenuLocation } from './LanguageMenu';

export function useLanguageMenuLocation(): LanguageMenuLocation {
  const location = useSetting<string>('general.languageMenuLocation');
  return location === 'header' || location === 'statusbar' || location === 'hidden'
    ? location
    : 'account';
}
