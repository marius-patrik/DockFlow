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

function flatten(
  value: Record<string, unknown>,
  prefix = '',
  out: Record<string, string> = {},
): Record<string, string> {
  for (const [key, entry] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (entry !== null && typeof entry === 'object') {
      flatten(entry as Record<string, unknown>, path, out);
    } else {
      out[path] = String(entry);
    }
  }
  return out;
}

const PLURAL_SUFFIX = /_(one|few|many|other)$/;

describe('i18n count coverage (UX §19)', () => {
  test('every count string ships CLDR plural forms in EN/CS/SK', () => {
    for (const bundle of [en, cs, sk]) {
      const flat = flatten(bundle as Record<string, unknown>);
      const pluralBases = new Set(
        Object.keys(flat)
          .filter((key) => PLURAL_SUFFIX.test(key))
          .map((key) => key.replace(PLURAL_SUFFIX, '')),
      );
      const singleForm = Object.keys(flat).filter(
        (key) =>
          flat[key]?.includes('{{count') && !PLURAL_SUFFIX.test(key) && !pluralBases.has(key),
      );
      expect(singleForm).toEqual([]);
      // Each plural base carries all four CLDR forms per locale.
      for (const base of [...pluralBases].filter((b) => flat[`${b}_other`]?.includes('{{count'))) {
        for (const suffix of ['one', 'few', 'many', 'other']) {
          expect(flat[`${base}_${suffix}`]).toBeTruthy();
        }
      }
    }
  });

  test('every plural base renders 1/3/5 in each locale', async () => {
    const flatEn = flatten(en as Record<string, unknown>);
    const bases = [
      ...new Set(
        Object.keys(flatEn)
          .filter((key) => PLURAL_SUFFIX.test(key))
          .map((key) => key.replace(PLURAL_SUFFIX, '')),
      ),
    ].filter((base) => flatEn[`${base}_other`]?.includes('{{count'));
    expect(bases.length).toBeGreaterThan(150);
    const i18n = i18next.createInstance();
    await i18n.init({
      lng: 'en',
      resources: {
        en: { translation: en },
        cs: { translation: cs },
        sk: { translation: sk },
      },
      interpolation: {
        escapeValue: false,
        format: (value: unknown, format: string | undefined, lng: string | undefined) =>
          format === 'number' && typeof value === 'number'
            ? new Intl.NumberFormat(lng ?? 'en').format(value)
            : String(value ?? ''),
      },
    });
    // Other placeholders get a stand-in so rendering proves the
    // plural form resolved instead of echoing the key.
    const standIns: Record<string, string> = {};
    for (const base of bases) {
      for (const match of (flatEn[`${base}_other`] ?? '').matchAll(/\{\{(\w+)/g)) {
        if (match[1] && match[1] !== 'count') standIns[match[1]] = 'x';
      }
    }
    for (const lng of ['en', 'cs', 'sk']) {
      await i18n.changeLanguage(lng);
      for (const base of bases) {
        for (const count of [1, 3, 5]) {
          const rendered = i18n.t(base, { ...standIns, count, suffix: '' });
          expect(rendered).not.toBe(base);
          expect(rendered).toContain(String(count));
        }
      }
    }
    // Grouped digits ride the numeric count (plural + format together).
    await i18n.changeLanguage('cs');
    expect(i18n.t('repository.globalSearch.resultsCount', { count: 1234 })).toContain('1');
    expect(i18n.t('music.discoverTrackCount', { count: 1 })).toBe('1 skladba');
    expect(i18n.t('music.discoverTrackCount', { count: 3 })).toBe('3 skladby');
    expect(i18n.t('music.discoverTrackCount', { count: 5 })).toBe('5 skladeb');
    await i18n.changeLanguage('sk');
    expect(i18n.t('problems.total', { count: 1 })).toBe('1 problém');
    expect(i18n.t('problems.total', { count: 3 })).toBe('3 problémy');
    expect(i18n.t('problems.total', { count: 5 })).toBe('5 problémov');
  });

  test('multi-word CS/SK strings identical to EN are product/technical terms only', () => {
    const flatEn = flatten(en as Record<string, unknown>);
    // Product names, file-format/field identifiers, format specimens
    // and cognates whose CS/SK form is the same word (commit, gist,
    // symbol). Anything else identical is untranslated leakage.
    const technical = new Set([
      'kicadDirectives.pinA',
      'kicadDirectives.pinB',
      'kicadNavigation.measure',
      'cadExport.reportVolume',
      'hosts.switched',
      'remote.lockStatus',
      'remote.traffic',
      'subtitle',
      'blenderWorkspaces.searchPlaceholder',
      'blenderInput.searchPlaceholder',
      'music.metadataArtworkArchive',
      'video.more.maxCll',
      'video.codecs.codec',
      'video.codecs.pixFmt',
      'video.codecs.hdr',
      'video.containers.probe',
      'video.playbackDepth.osdPreview',
      'video.audioCodecs.codec',
      'video.audioCodecs.languagesPlaceholder',
      'video.chapters.skipEntry',
      'sheet.themes.slot_dk1',
      'sheet.themes.slot_dk2',
      'repository.thread.commitsCount_one',
      'repository.insights.commitsCount_one',
      'repository.releases.tag',
      'repository.copilot.planBusiness',
      'repository.copilot.planEnterprise',
      'repository.copilot.planIndividual',
      'repository.copilot.planFree',
      'repository.connectDialog.enterpriseHost',
      'repository.code.rawUrl',
      'repository.refs.revertCherryPick',
      'repository.globalSearch.savedName',
      'repository.projectsPage.kindPull',
      'repository.projectsPage.viewTitleFilter',
      'repository.settingsPage.pagesTitle',
      'repository.socialPage.gistsCount_one',
      'repository.orgsPage.samlSsoUrl',
      'repository.orgsPage.samlDigest',
      'browser.devtools',
      'document.statusItem.locks',
      'document.symCount_one',
      'document.hfFormatName.decimal',
      'document.hfFormatName.roman-lower',
      'document.hfFormatName.roman-upper',
      'document.hfFormatName.letter-lower',
      'document.hfFormatName.letter-upper',
      'databasePanel.rolePanel',
      'keychain.importExport.title',
      'workbenchCommands.symbol',
      'greasePencil.title',
      'kicadView3d.modelDiagnostics',
    ]);
    for (const bundle of [cs, sk]) {
      const flat = flatten(bundle as Record<string, unknown>);
      const identical = Object.keys(flatEn).filter(
        (key) => flat[key] === flatEn[key] && flatEn[key]?.trim().includes(' '),
      );
      expect(identical.filter((key) => !technical.has(key))).toEqual([]);
    }
  });
});
