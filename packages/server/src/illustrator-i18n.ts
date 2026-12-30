import { collate } from '@dockflow/plugin-vector/functions/illustrator/collate';
import { diacriticsCoverage } from '@dockflow/plugin-vector/functions/illustrator/diacritics-coverage';
import { fontFallbackChain } from '@dockflow/plugin-vector/functions/illustrator/font-fallback-chain';
import { formatDate } from '@dockflow/plugin-vector/functions/illustrator/format-date';
import { formatMeasurement } from '@dockflow/plugin-vector/functions/illustrator/format-measurement';
import { formatNumber } from '@dockflow/plugin-vector/functions/illustrator/format-number';
import { hyphenate } from '@dockflow/plugin-vector/functions/illustrator/hyphenate';
import { I18N_CATALOGUE, TERM_CATALOGUE } from '@dockflow/plugin-vector/functions/illustrator/i18n';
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
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Illustrator slice-31 procedures (parity §25 i18n EN/CS/SK), auto-MCP. */
const localeInput = z.enum(['en', 'cs', 'sk']).optional();

export const illustratorI18nProcedures = {
  i18nCatalogue: protectedProcedure.query(async () => ({
    items: I18N_CATALOGUE,
    terms: TERM_CATALOGUE,
    missing: missingTranslations(),
  })),
  i18nOp: protectedProcedure
    .input(
      z.object({
        op: z.enum([
          'term',
          'format',
          'parse',
          'quotes',
          'spell',
          'hyphenate',
          'collate',
          'shortcut',
          'metadata',
          'audit',
        ]),
        locale: localeInput,
        id: z.string().max(100).optional(),
        text: z.string().max(10000).optional(),
        value: z.number().finite().optional(),
        unit: z.enum(['pt', 'mm', 'cm', 'in', 'px']).optional(),
        names: z.array(z.string().max(200)).max(1000).optional(),
        shortcut: z.string().max(100).optional(),
        family: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const locale = normalizeLocale(input.locale);
      const text = input.text ?? '';
      switch (input.op) {
        case 'term':
          return {
            term: lookupTerm(input.id ?? '', locale),
            localized: localizeName(input.id ?? '', locale),
          };
        case 'format':
          return {
            number: formatNumber(input.value ?? 0, locale),
            measurement: formatMeasurement(input.value ?? 0, input.unit ?? 'mm', locale),
            date: formatDate(text || new Date().toISOString(), locale),
          };
        case 'parse':
          return { parsed: parseMeasurement(text, input.unit ?? 'pt') };
        case 'quotes':
          return { text: punctuationSpacing(smartQuotes(text, locale), locale) };
        case 'spell':
          return { findings: spellCheck(text, locale) };
        case 'hyphenate':
          return {
            hyphenated: text
              .split(/\s+/)
              .map((word) => hyphenate(word, locale))
              .join(' '),
          };
        case 'collate':
          return { sorted: collate(input.names ?? [], locale) };
        case 'shortcut':
          return { display: shortcutDisplay(input.shortcut ?? '', locale) };
        case 'metadata':
          return {
            metadata: languageMetadata(locale),
            fallbackChain: fontFallbackChain(input.family ?? 'Inter', locale),
          };
        case 'audit':
          return {
            missing: missingTranslations(),
            diacritics: diacriticsCoverage(text),
            direction: textDirection(text),
          };
      }
    }),
};
