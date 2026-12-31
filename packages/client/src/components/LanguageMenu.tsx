export type LanguageMenuLocation = 'header' | 'statusbar' | 'account' | 'hidden';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'cs', label: 'Čeština' },
  { code: 'sk', label: 'Slovenčina' },
] as const;
export { AccountLanguageMenu } from './account-language-menu';
export { ShellLanguageMenu } from './shell-language-menu';
export { SignedOutLanguageMenu } from './signed-out-language-menu';
