import { describe, expect, test } from 'bun:test';
import i18next from 'i18next';
import cs from '../../../packages/client/src/i18n/cs';
import en from '../../../packages/client/src/i18n/en';
import sk from '../../../packages/client/src/i18n/sk';
import {
  flattenTranslations,
  type TranslationTree,
} from '../../../packages/client/src/lib/i18n-parity/flatten-translations';

// UX §19 English-leakage gate: a CS/SK string byte-identical to EN
// with two or more words is untranslated unless it is a proper name
// or a technical term that is identical in CS/SK (product names,
// ffprobe field names, protocol labels). New leakage fails here;
// translating a string removes it from the allowlist naturally.
const IDENTICAL_BY_DESIGN = new Set([
  'cadSketch.importCurves', // Import DXF/SVG — format names
  'remote.httpsPort', // HTTPS port
  'remote.lockStatus', // Tailnet Lock (Tailscale feature name)
  'music.metadataArtworkArchive', // Cover Art Archive (service name)
  'video.more.maxCll', // HDR MaxCLL (nits)
  'video.codecs.codec', // ffprobe field name
  'video.codecs.pixFmt',
  'video.containers.probe',
  'video.audioCodecs.codec',
  'repository.copilot.planBusiness', // Copilot plan names
  'repository.copilot.planEnterprise',
  'repository.copilot.planIndividual',
  'repository.copilot.planFree',
  'repository.connectDialog.enterpriseHost', // GitHub Enterprise
  'repository.projectsPage.kindPull', // pull request (GitHub term)
  'repository.settingsPage.pagesTitle', // GitHub Pages
  'repository.orgsPage.samlSsoUrl', // SSO URL
  'document.statusItem.locks', // Caps/Num lock (key names)
  'greasePencil.title', // Blender feature name
  'remoteServers.ssh-forward', // SSH forward
  'remoteServers.sshPort', // SSH port
  'remoteServers.transport.ssh-forward',
  'blenderPerformance.chunkKb', // Chunk KB (unit label)
  'panelUx.erDiagram', // ER diagram (identical in CS/SK)
  'panelUx.erView',
]);

describe('i18n leakage (UX §19)', () => {
  test('CS/SK multi-word strings are translated or identical by design', () => {
    const flat = {
      en: flattenTranslations(en as TranslationTree),
      cs: flattenTranslations(cs as TranslationTree),
      sk: flattenTranslations(sk as TranslationTree),
    };
    for (const locale of ['cs', 'sk'] as const) {
      const leaked = Object.keys(flat.en).filter(
        (key) =>
          flat[locale][key] === flat.en[key] &&
          /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(flat.en[key] ?? '') &&
          !IDENTICAL_BY_DESIGN.has(key),
      );
      expect(leaked).toEqual([]);
    }
  });

  test('converted count nouns render 1 / 2–4 / 5+ per locale', async () => {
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
    expect(i18n.t('problems.total', { count: 1 })).toBe('1 problem');
    expect(i18n.t('problems.total', { count: 5 })).toBe('5 problems');
    await i18n.changeLanguage('cs');
    expect(i18n.t('problems.total', { count: 1 })).toBe('1 problém');
    expect(i18n.t('problems.total', { count: 3 })).toBe('3 problémy');
    expect(i18n.t('problems.total', { count: 5 })).toBe('5 problémů');
    expect(i18n.t('music.discoverTrackCount', { count: 3 })).toBe('3 skladby');
    await i18n.changeLanguage('sk');
    expect(i18n.t('problems.total', { count: 1 })).toBe('1 problém');
    expect(i18n.t('problems.total', { count: 3 })).toBe('3 problémy');
    expect(i18n.t('problems.total', { count: 5 })).toBe('5 problémov');
    expect(i18n.t('cadExport.reportFiles', { count: 3 })).toBe('3 súbory');
  });
});
