import { describe, expect, test } from 'bun:test';
import i18next from 'i18next';
import cs from '../../src/i18n/cs';
import en from '../../src/i18n/en';
import sk from '../../src/i18n/sk';

// UX §19: count strings render the CLDR plural form for the locale —
// 1 / 2–4 / 5+ in CS/SK, 1 / other in EN — never "(s)" placeholders.
describe('i18n pluralisation (UX §19)', () => {
  test('count strings pluralise per locale', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({
      lng: 'en',
      resources: {
        en: { translation: en },
        cs: { translation: cs },
        sk: { translation: sk },
      },
      interpolation: { escapeValue: false },
    });
    expect(i18n.t('panelStates.copiedFiles', { count: 1 })).toBe('Copied 1 file');
    expect(i18n.t('panelStates.copiedFiles', { count: 5 })).toBe('Copied 5 files');
    expect(i18n.t('browser.restoreSession', { count: 1 })).toBe(
      'Restore 1 tab from your last session?',
    );
    await i18n.changeLanguage('cs');
    expect(i18n.t('panelStates.copiedFiles', { count: 1 })).toBe('Zkopírován 1 soubor');
    expect(i18n.t('panelStates.copiedFiles', { count: 3 })).toBe('Zkopírovány 3 soubory');
    expect(i18n.t('panelStates.copiedFiles', { count: 5 })).toBe('Zkopírováno 5 souborů');
    await i18n.changeLanguage('sk');
    expect(i18n.t('panelStates.copiedFiles', { count: 1 })).toBe('Skopírovaný 1 súbor');
    expect(i18n.t('panelStates.copiedFiles', { count: 3 })).toBe('Skopírované 3 súbory');
    expect(i18n.t('panelStates.copiedFiles', { count: 5 })).toBe('Skopírovaných 5 súborov');
  });
});
