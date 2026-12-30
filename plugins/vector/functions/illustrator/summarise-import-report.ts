import type { ImportReportSummary } from './format-fidelity';

/** Categorise an import conversion report; nothing is dropped silently. */
export function summariseImportReport(conversions: string[]): ImportReportSummary {
  const buckets: Record<'fonts' | 'effects' | 'colours' | 'approximations' | 'other', string[]> = {
    fonts: [],
    effects: [],
    colours: [],
    approximations: [],
    other: [],
  };
  for (const line of conversions) {
    const lower = line.toLowerCase();
    if (/font|typeface|glyph/.test(lower)) buckets.fonts.push(line);
    else if (/effect|shadow|blur|expand/.test(lower)) buckets.effects.push(line);
    else if (/colou?r|spot|cmyk|rgb|icc|profile/.test(lower)) buckets.colours.push(line);
    else if (/approx|flatten|substitut|convert|unsupported|dropped|ignored/.test(lower))
      buckets.approximations.push(line);
    else buckets.other.push(line);
  }
  const lossy = buckets.approximations.length > 0;
  return {
    total: conversions.length,
    ...buckets,
    severity: conversions.length === 0 ? 'clean' : lossy ? 'lossy' : 'noted',
    summary:
      conversions.length === 0
        ? 'Import clean: no conversions.'
        : `Import report: ${conversions.length} item(s) — ${buckets.fonts.length} fonts, ${buckets.effects.length} effects, ${buckets.colours.length} colours, ${buckets.approximations.length} approximations, ${buckets.other.length} other.`,
  };
}
