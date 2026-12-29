import { describe, expect, test } from 'bun:test';
import i18next from 'i18next';
import cs from '../../src/i18n/cs';
import en from '../../src/i18n/en';
import sk from '../../src/i18n/sk';
import { findSingleFormCountStrings } from '../../src/lib/i18n-parity/find-single-form-count-strings';
import { findUntranslatedStrings } from '../../src/lib/i18n-parity/find-untranslated-strings';
import {
  flattenTranslations,
  type TranslationTree,
} from '../../src/lib/i18n-parity/flatten-translations';

// UX §19: no English leakage in CS/SK. The shipped identical-prose
// list is exactly the deliberate identicals — product names (Copilot
// plans, GitHub Pages, Tailnet Lock, Grease Pencil, Cover Art
// Archive), formats/units (ffprobe fields, mm³, SSH port, ER diagram),
// example placeholders and template-only strings. A new entry means a
// string was copied untranslated; translate it or, if it is a
// deliberate identical, add it here in the same change.
const DELIBERATE_IDENTICALS = [
  'kicadDirectives.pinA',
  'kicadDirectives.pinB',
  'remote.lockStatus',
  'subtitle',
  'blenderWorkspaces.searchPlaceholder',
  'blenderInput.searchPlaceholder',
  'music.metadataArtworkArchive',
  'video.more.multiViewHint',
  'video.more.maxCll',
  'video.codecs.codec',
  'video.codecs.pixFmt',
  'video.codecs.hdr',
  'video.containers.probe',
  'video.playbackDepth.osdPreview',
  'video.audioCodecs.codec',
  'sheet.themes.slot_dk1',
  'sheet.themes.slot_dk2',
  'repository.releases.tag',
  'repository.copilot.planBusiness',
  'repository.copilot.planEnterprise',
  'repository.copilot.planIndividual',
  'repository.copilot.planFree',
  'repository.connectDialog.enterpriseHost',
  'repository.refs.revertCherryPick',
  'repository.projectsPage.kindPull',
  'repository.settingsPage.pagesTitle',
  'repository.orgsPage.samlSsoUrl',
  'browser.devtools',
  'document.hfFormatName.roman-lower',
  'document.hfFormatName.roman-upper',
  'keychain.importExport.title',
  'greasePencil.title',
  'remoteServers.ssh-forward',
  'remoteServers.sshPort',
  'remoteServers.transport.ssh-forward',
  'panelUx.erDiagram',
  'panelUx.erView',
];

describe('i18n leakage audit (UX §19)', () => {
  test('findUntranslatedStrings lists identical prose, keeps cognates and units', () => {
    expect(
      findUntranslatedStrings(
        { a: 'Open file', b: 'Export', c: '{{count}} mm', d: 'Save changes' },
        { a: 'Open file', b: 'Export', c: '{{count}} mm', d: 'Uložit změny' },
      ),
    ).toEqual(['a']);
  });

  test('shipped CS/SK identical prose is exactly the deliberate identicals', () => {
    const flatEn = flattenTranslations(en as TranslationTree);
    expect(findUntranslatedStrings(flatEn, flattenTranslations(cs as TranslationTree))).toEqual(
      DELIBERATE_IDENTICALS,
    );
    expect(findUntranslatedStrings(flatEn, flattenTranslations(sk as TranslationTree))).toEqual([
      ...DELIBERATE_IDENTICALS.slice(0, 25),
      'repository.projectsPage.viewTitleFilter',
      ...DELIBERATE_IDENTICALS.slice(25),
    ]);
  });

  test('findSingleFormCountStrings lists count strings without plural siblings', () => {
    expect(
      findSingleFormCountStrings({
        'a.total': '{{count}} things',
        'b.files_one': '{{count}} file',
        'b.files_other': '{{count}} files',
        'c.label': 'Files',
      }),
    ).toEqual(['a.total']);
  });

  test('converted count strings render 1 / 3 / 5 correctly per locale', async () => {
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
    expect(i18n.t('music.discoverTrackCount', { count: 1 })).toBe('1 skladba');
    await i18n.changeLanguage('sk');
    expect(i18n.t('problems.total', { count: 3 })).toBe('3 problémy');
    expect(i18n.t('problems.total', { count: 5 })).toBe('5 problémov');
    expect(i18n.t('keychain.decryptFailures', { count: 1 })).toBe(
      '1 položku sa nepodarilo dešifrovať',
    );
  });
});
