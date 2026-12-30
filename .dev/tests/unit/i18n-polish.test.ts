import { describe, expect, test } from 'bun:test';
import { resolveEditorSettingsOptions } from '@dockflow/plugin-code/functions/editor-options/resolve-editor-settings-options';
import { buttonVariants } from '../../../packages/client/src/components/ui/button';
import en from '../../../packages/client/src/i18n/en';
import {
  flattenTranslations,
  type TranslationTree,
} from '../../../packages/client/src/lib/i18n-parity/flatten-translations';
import { buildTranslationReportUrl } from '../../../packages/client/src/lib/i18n-polish/build-translation-report-url';
import { pseudoLocaliseString } from '../../../packages/client/src/lib/i18n-polish/pseudo-localise-string';
import { translationContributionUrl } from '../../../packages/client/src/lib/i18n-polish/translation-contribution-url';
import { localeDirection } from '../../../packages/client/src/lib/layout-direction/locale-direction';
import { resolveLayoutDirection } from '../../../packages/client/src/lib/layout-direction/resolve-layout-direction';
import { resolveEditorSettingsOptions } from '../../../packages/lib/src/editor-options/resolve-editor-settings-options';

describe('layout direction (UX §19 RTL readiness)', () => {
  test('shipped locales are ltr, RTL scripts mirror', () => {
    for (const locale of ['en', 'cs', 'sk', 'de-DE', '', undefined, 42]) {
      expect(localeDirection(locale)).toBe('ltr');
    }
    for (const locale of ['ar', 'ar-EG', 'he', 'fa_IR', 'ur', 'yi']) {
      expect(localeDirection(locale)).toBe('rtl');
    }
  });

  test('explicit setting wins, junk falls back to the locale', () => {
    expect(resolveLayoutDirection('rtl', 'en')).toBe('rtl');
    expect(resolveLayoutDirection('ltr', 'ar')).toBe('ltr');
    expect(resolveLayoutDirection('auto', 'ar')).toBe('rtl');
    expect(resolveLayoutDirection('sideways', 'cs')).toBe('ltr');
    expect(resolveLayoutDirection(undefined, undefined)).toBe('ltr');
  });
});

describe('pseudo-localisation (UX §19 long translations)', () => {
  test('expands, accents and brackets while preserving placeholders', () => {
    const out = pseudoLocaliseString('Copied {{count}} files');
    expect(out).toContain('{{count}}');
    expect(out.startsWith('⟦')).toBe(true);
    expect(out.endsWith('⟧')).toBe(true);
    expect(out.length).toBeGreaterThan('Copied {{count}} files'.length * 1.3);
    expect(pseudoLocaliseString('')).toBe('');
  });

  test('every shipped EN string pseudo-localises with placeholders intact', () => {
    const flat = flattenTranslations(en as TranslationTree);
    const entries = Object.entries(flat);
    expect(new Set(entries.map(([key]) => key)).size).toBe(entries.length);
    for (const [, value] of entries) {
      const out = pseudoLocaliseString(value);
      for (const placeholder of value.match(/\{\{[^}]+\}\}/g) ?? []) {
        expect(out).toContain(placeholder);
      }
      if (value) expect(out.length).toBeGreaterThan(value.length);
    }
  });

  test('canonical button clips long labels instead of blowing out its row', () => {
    const classes = buttonVariants({ variant: 'default', size: 'default' });
    expect(classes).toContain('min-w-0');
    expect(classes).toContain('max-w-full');
    expect(classes).toContain('overflow-hidden');
    expect(buttonVariants({ size: 'icon' })).toContain('shrink-0');
  });
});

describe('community translation flow (UX §19)', () => {
  test('report URL is a prefilled translation issue for the locale', () => {
    const url = new URL(
      buildTranslationReportUrl({ locale: 'cs', key: 'trust.data.cache.label', current: 'Cache' }),
    );
    expect(url.origin + url.pathname).toBe('https://github.com/marius-patrik/DockFlow/issues/new');
    expect(url.searchParams.get('template')).toBe('translation.yml');
    expect(url.searchParams.get('title')).toContain('cs');
    expect(url.searchParams.get('title')).toContain('trust.data.cache.label');
    expect(url.searchParams.get('body')).toContain('Current text: Cache');
    expect(url.searchParams.get('labels')).toBe('i18n');
  });

  test('contribution URL points at the locale sources, junk locale falls back', () => {
    expect(translationContributionUrl('sk')).toEndWith('/tree/dev/packages/client/src/i18n/sk');
    expect(translationContributionUrl('xx')).toEndWith('/tree/dev/packages/client/src/i18n/en');
  });
});

describe('editor hover documentation (UX §20 code editor)', () => {
  test('hover is on by default and the setting turns it off', () => {
    expect(resolveEditorSettingsOptions({}).hover).toEqual({ enabled: 'on', delay: 300 });
    expect(resolveEditorSettingsOptions({ 'editor.hover.enabled': false }).hover.enabled).toBe(
      'off',
    );
    expect(
      resolveEditorSettingsOptions({ 'editor.hover.enabled': 'junk', 'editor.hoverDelay': 0 })
        .hover,
    ).toEqual({ enabled: 'on', delay: 0 });
  });
});
