import type { DictationLanguage } from './dictation';

export function dictationLanguages(): DictationLanguage[] {
  return [
    { code: 'en-GB', label: 'English (UK)' },
    { code: 'en-US', label: 'English (US)' },
    { code: 'sk-SK', label: 'Slovenčina' },
    { code: 'cs-CZ', label: 'Čeština' },
    { code: 'de-DE', label: 'Deutsch' },
    { code: 'fr-FR', label: 'Français' },
  ];
}
