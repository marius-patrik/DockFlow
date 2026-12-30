import { CONTRACT_PAPER_CM } from '@dockflow/plugin-document/functions/layout';
import { normalizeColumns } from '@dockflow/plugin-document/functions/normalize-columns';
import { normalizeLineNumbers } from '@dockflow/plugin-document/functions/normalize-line-numbers';
import { DOCX_FORMAT, DOCX_TYPE, type DocumentSection, TWIPS_PER_CM } from './sections';

/** docx sectPr XML for a section (round-trips via parseSectPrXml). */
export function sectPrXml(section: DocumentSection): string {
  const setup = section.effectiveSetup;
  const paper = setup.customPaperCm ?? CONTRACT_PAPER_CM[setup.paper];
  const landscape = setup.orientation === 'landscape';
  const w = Math.round((landscape ? paper.heightCm : paper.widthCm) * TWIPS_PER_CM);
  const h = Math.round((landscape ? paper.widthCm : paper.heightCm) * TWIPS_PER_CM);
  const margin = Math.round(setup.marginCm * TWIPS_PER_CM);
  const header = Math.round((setup.headerDistanceCm ?? 1.25) * TWIPS_PER_CM);
  const footer = Math.round((setup.footerDistanceCm ?? 1.25) * TWIPS_PER_CM);
  const gutter = Math.round((setup.gutterCm ?? 0) * TWIPS_PER_CM);
  const columns = normalizeColumns(setup.columns);
  const config = section.effectiveHeaderFooter;
  const pageNumber = config.pageNumber;
  const parts = [
    `<w:type w:val="${DOCX_TYPE[section.startType]}"/>`,
    `<w:pgSz w:w="${w}" w:h="${h}"${landscape ? ' w:orient="landscape"' : ''}/>`,
    `<w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="${header}" w:footer="${footer}" w:gutter="${gutter}"/>`,
    `<w:cols w:num="${columns.count}" w:space="${Math.round(columns.spacingCm * TWIPS_PER_CM)}"${columns.lineBetween ? ' w:sep="1"' : ''}/>`,
    `<w:pgNumType w:fmt="${DOCX_FORMAT[pageNumber.format]}"${pageNumber.startAt !== null ? ` w:start="${pageNumber.startAt}"` : ''}/>`,
  ];
  if (config.differentFirstPage) parts.push('<w:titlePg/>');
  const lineNumbers = normalizeLineNumbers(setup.lineNumbers);
  if (lineNumbers.mode !== 'none') {
    const restart =
      lineNumbers.mode === 'restart-page'
        ? 'newPage'
        : lineNumbers.mode === 'restart-section'
          ? 'newSection'
          : 'continuous';
    parts.push(
      `<w:lnNumType w:countBy="${lineNumbers.countBy}" w:start="${lineNumbers.startAt}" w:distance="${Math.round(lineNumbers.distanceCm * TWIPS_PER_CM)}" w:restart="${restart}"/>`,
    );
  }
  if (setup.verticalAlign && setup.verticalAlign !== 'top') {
    const vAlign = setup.verticalAlign === 'justified' ? 'both' : setup.verticalAlign;
    parts.push(`<w:vAlign w:val="${vAlign}"/>`);
  }
  return `<w:sectPr>${parts.join('')}</w:sectPr>`;
}
