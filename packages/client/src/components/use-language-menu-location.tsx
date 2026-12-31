import { useSetting } from '@/lib/use-setting';
import type { LanguageMenuLocation } from './LanguageMenu';

export function useLanguageMenuLocation(): LanguageMenuLocation {
  const location = useSetting<string>('general.languageMenuLocation');
  return location === 'header' || location === 'statusbar' || location === 'hidden'
    ? location
    : 'account';
}
