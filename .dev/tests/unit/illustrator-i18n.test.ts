import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
import { collate } from '@dockflow/plugin-vector/functions/illustrator/collate';
import { diacriticsCoverage } from '@dockflow/plugin-vector/functions/illustrator/diacritics-coverage';
import { formatMeasurement } from '@dockflow/plugin-vector/functions/illustrator/format-measurement';
import { formatNumber } from '@dockflow/plugin-vector/functions/illustrator/format-number';
=======
import { formatNumber } from '@dockflow/plugin-pcb/functions/format-number';
import { collate } from '@dockflow/plugin-vector/functions/illustrator/collate';
import { diacriticsCoverage } from '@dockflow/plugin-vector/functions/illustrator/diacritics-coverage';
import { formatMeasurement } from '@dockflow/plugin-vector/functions/illustrator/format-measurement';
>>>>>>> origin/agent/fix-final-devtools
import { hyphenate } from '@dockflow/plugin-vector/functions/illustrator/hyphenate';
import { languageMetadata } from '@dockflow/plugin-vector/functions/illustrator/language-metadata';
import { localizeName } from '@dockflow/plugin-vector/functions/illustrator/localize-name';
import { lookupTerm } from '@dockflow/plugin-vector/functions/illustrator/lookup-term';
import { missingTranslations } from '@dockflow/plugin-vector/functions/illustrator/missing-translations';
import { normalizeLocale } from '@dockflow/plugin-vector/functions/illustrator/normalize-locale';
import { parseMeasurement } from '@dockflow/plugin-vector/functions/illustrator/parse-measurement';
import { punctuationSpacing } from '@dockflow/plugin-vector/functions/illustrator/punctuation-spacing';
import { shortcutDisplay } from '@dockflow/plugin-vector/functions/illustrator/shortcut-display';
import { smartQuotes } from '@dockflow/plugin-vector/functions/illustrator/smart-quotes';
import { spellCheck } from '@dockflow/plugin-vector/functions/illustrator/spell-check';
import { textDirection } from '@dockflow/plugin-vector/functions/illustrator/text-direction';

describe('vector i18n §25', () => {
  test('locale normalisation and terms with fallback', () => {
    expect(normalizeLocale('cs-CZ')).toBe('cs');
    expect(normalizeLocale('xx')).toBe('en');
    expect(normalizeLocale(null)).toBe('en');
    expect(lookupTerm('pen', 'cs').text).toBe('Pero');
    expect(lookupTerm('multiply', 'sk').text).toBe('Násobiť');
    expect(lookupTerm('nope', 'cs').fellBack).toBe(true);
    expect(missingTranslations()).toEqual([]);
    expect(localizeName('My Layer', 'cs')).toBe('My Layer');
    expect(localizeName('poster', 'sk')).toBe('Plagát');
  });

  test('number/measurement formatting and both-separator parsing', () => {
    expect(formatNumber(1234.5, 'cs')).toContain('234,50');
    expect(formatNumber(1234.5, 'en')).toContain('1,234.50');
    expect(formatMeasurement(72, 'mm', 'cs')).toContain('25,40');
    expect(parseMeasurement('12,5 mm')?.points).toBeCloseTo((12.5 * 72) / 25.4, 5);
    expect(parseMeasurement('12.5mm')?.value).toBe(12.5);
    expect(parseMeasurement('1 234,5 pt')?.value).toBe(1234.5);
    expect(parseMeasurement('1,234.5 pt')?.value).toBe(1234.5);
    expect(parseMeasurement('junk')).toBeNull();
  });

  test('smart quotes and punctuation spacing', () => {
    expect(smartQuotes('"hi"', 'en')).toBe('“hi”');
    expect(smartQuotes('"ahoj"', 'cs')).toBe('„ahoj“');
    expect(smartQuotes('"ahoj"', 'sk')).toBe('„ahoj“');
    expect(smartQuotes("don't", 'en')).toBe('don’t');
    expect(punctuationSpacing('50%', 'cs')).toBe('50 %');
    expect(punctuationSpacing('50 %', 'en')).toBe('50%');
  });

  test('spelling, hyphenation, diacritics', () => {
    expect(spellCheck('barva dokument', 'cs')).toEqual([]);
    const findings = spellCheck('barva dokumnet', 'cs');
    expect(findings[0]?.word).toBe('dokumnet');
    expect(findings[0]?.suggestions).toContain('dokument');
    expect(hyphenate('dokumentace', 'cs')).toContain('-');
    expect(hyphenate('cat', 'en')).toBe('cat');
    expect(diacriticsCoverage('červená žlutá').hasDiacritics).toBe(true);
    expect(diacriticsCoverage('plain').hasDiacritics).toBe(false);
  });

  test('collation, QWERTZ shortcuts, metadata, RTL', () => {
    expect(collate(['žlutá', 'červená', 'modrá'], 'cs')[0]).toBe('červená');
    expect(shortcutDisplay('Ctrl+Z', 'cs')).toBe('Ctrl+Y');
    expect(shortcutDisplay('Ctrl+Y', 'sk')).toBe('Ctrl+Z');
    expect(shortcutDisplay('Ctrl+Z', 'en')).toBe('Ctrl+Z');
    expect(languageMetadata('sk').pdfLang).toBe('sk-SK');
    expect(textDirection('hello')).toBe('ltr');
    expect(textDirection('שלום')).toBe('rtl');
    expect(textDirection('hello שלום')).toBe('mixed');
  });
});
