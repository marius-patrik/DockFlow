import type { DocumentSection, SectionNumbering } from './sections';

/**
 * Resolve displayed page numbers per section given each section's
 * physical page count. Restart (startAt) or continue; even/odd
 * section starts insert a filler page when parity requires it.
 */
export function resolvePageNumbering(
  sections: DocumentSection[],
  pagesPerSection: number[],
): SectionNumbering[] {
  const out: SectionNumbering[] = [];
  let physical = 0;
  let nextDisplayed = 1;
  sections.forEach((section, i) => {
    const pages = Math.max(0, Math.round(pagesPerSection[i] ?? 0));
    let fillerPages = 0;
    if (i > 0 && (section.startType === 'even-page' || section.startType === 'odd-page')) {
      const firstPhysical = physical + 1;
      const wantEven = section.startType === 'even-page';
      if ((firstPhysical % 2 === 0) !== wantEven) fillerPages = 1;
    }
    physical += fillerPages;
    const settings = section.ownHeaderFooter.pageNumber;
    const restarted = settings.startAt !== null;
    const firstDisplayed = restarted ? (settings.startAt as number) : nextDisplayed;
    const lastDisplayed = pages > 0 ? firstDisplayed + pages - 1 : firstDisplayed;
    out.push({
      index: i,
      fillerPages,
      firstDisplayed,
      lastDisplayed,
      format: settings.format,
      restarted,
    });
    physical += pages;
    nextDisplayed = lastDisplayed + 1;
  });
  return out;
}
