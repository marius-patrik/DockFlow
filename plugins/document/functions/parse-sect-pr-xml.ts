import type {
  HeaderFooterConfig,
  PageSetup,
  SectionProperties,
  SectionStartType,
} from '@dockflow/lib/document-types';
import { CONTRACT_PAPER_CM } from '@dockflow/plugin-document/functions/layout';
import { normalizeColumns } from '@dockflow/plugin-document/functions/normalize-columns';
import { normalizeHeaderFooter } from '@dockflow/plugin-document/functions/normalize-header-footer';
import { normalizeSectionProperties } from './normalize-section-properties';
import { DOCX_FORMAT, DOCX_TYPE, TWIPS_PER_CM } from './sections';

function attr(xml: string, tag: string, name: string): string | null {
  const match = new RegExp(`<w:${tag}\\b[^>]*\\bw:${name}="([^"]*)"`).exec(xml);
  return match ? (match[1] as string) : null;
}

/** Parse docx sectPr XML back into start type + section properties. */
export function parseSectPrXml(xml: string): {
  startType: SectionStartType;
  properties: SectionProperties;
} {
  const type = attr(xml, 'type', 'val');
  const startType =
    (Object.entries(DOCX_TYPE).find(([, v]) => v === type)?.[0] as SectionStartType) ?? 'next-page';
  const properties: SectionProperties = {};
  const pgW = Number(attr(xml, 'pgSz', 'w'));
  const pgH = Number(attr(xml, 'pgSz', 'h'));
  if (pgW > 0 && pgH > 0) {
    const orient = attr(xml, 'pgSz', 'orient');
    properties.orientation = orient === 'landscape' ? 'landscape' : 'portrait';
    const widthCm = (orient === 'landscape' ? pgH : pgW) / TWIPS_PER_CM;
    const heightCm = (orient === 'landscape' ? pgW : pgH) / TWIPS_PER_CM;
    const known = (
      Object.entries(CONTRACT_PAPER_CM) as Array<
        [PageSetup['paper'], { widthCm: number; heightCm: number }]
      >
    ).find(
      ([, size]) =>
        Math.abs(size.widthCm - widthCm) < 0.1 && Math.abs(size.heightCm - heightCm) < 0.1,
    );
    if (known) properties.paper = known[0];
    else properties.customPaperCm = { widthCm, heightCm };
  }
  const margin = Number(attr(xml, 'pgMar', 'top'));
  if (margin > 0) properties.marginCm = margin / TWIPS_PER_CM;
  const header = Number(attr(xml, 'pgMar', 'header'));
  if (header > 0) properties.headerDistanceCm = header / TWIPS_PER_CM;
  const footer = Number(attr(xml, 'pgMar', 'footer'));
  if (footer > 0) properties.footerDistanceCm = footer / TWIPS_PER_CM;
  const gutter = Number(attr(xml, 'pgMar', 'gutter'));
  if (gutter > 0) properties.gutterCm = gutter / TWIPS_PER_CM;
  const cols = Number(attr(xml, 'cols', 'num'));
  if (cols > 0) {
    properties.columns = normalizeColumns({
      count: cols,
      spacingCm: Number(attr(xml, 'cols', 'space')) / TWIPS_PER_CM || undefined,
      lineBetween: attr(xml, 'cols', 'sep') === '1',
    });
  }
  const fmt = attr(xml, 'pgNumType', 'fmt');
  const start = attr(xml, 'pgNumType', 'start');
  const titlePg = /<w:titlePg\b/.test(xml);
  if (fmt || start || titlePg) {
    const format =
      (Object.entries(DOCX_FORMAT).find(([, v]) => v === fmt)?.[0] as
        | HeaderFooterConfig['pageNumber']['format']
        | undefined) ?? 'decimal';
    const config = normalizeHeaderFooter(null);
    config.differentFirstPage = titlePg;
    config.pageNumber = {
      ...config.pageNumber,
      format,
      startAt: start ? Math.max(1, Math.round(Number(start)) || 1) : null,
    };
    properties.headerFooter = config;
  }
  return { startType, properties: normalizeSectionProperties(properties) };
}
