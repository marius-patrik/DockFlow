import { CONTRACT_PAPER_CM } from '@dockflow/plugin-document/functions/layout';
import { normalizeColumns } from '@dockflow/plugin-document/functions/normalize-columns';
import type { DocumentSection } from './sections';

/** Typst clause that opens a section (setup + start break). */
export function sectionTypstClause(section: DocumentSection): string {
  const setup = section.effectiveSetup;
  const paper = setup.customPaperCm ?? CONTRACT_PAPER_CM[setup.paper];
  const landscape = setup.orientation === 'landscape';
  const width = landscape ? paper.heightCm : paper.widthCm;
  const height = landscape ? paper.widthCm : paper.heightCm;
  const columns = normalizeColumns(setup.columns).count;
  const lines = [`#set page(width: ${width}cm, height: ${height}cm, margin: ${setup.marginCm}cm)`];
  if (columns > 1) lines.push(`#columns(${columns})`);
  if (section.index > 0) {
    if (section.startType === 'next-page') lines.push('#pagebreak()');
    else if (section.startType === 'even-page') lines.push('#pagebreak(to: "even")');
    else if (section.startType === 'odd-page') lines.push('#pagebreak(to: "odd")');
    // continuous: no break; column change above balances at the break.
  }
  return lines.join('\n');
}
