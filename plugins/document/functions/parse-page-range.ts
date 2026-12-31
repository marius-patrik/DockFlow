import type { PageRangeResult, SectionPages } from './printing';

/**
 * Word page-range syntax: `1,3,5-12`, open `5-` / `-3`, section
 * pages `p1s2`, section ranges `p1s2-p3s2` and `p2s1-4s1` style
 * shorthand is not Word syntax so it errors, whole section `s2`.
 */
export function parsePageRange(
  spec: string,
  pageCount: number,
  sections: SectionPages[] = [],
): PageRangeResult {
  const pages: number[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const total = Math.max(0, Math.floor(pageCount));
  const push = (page: number, token: string) => {
    if (page < 1 || page > total) {
      warnings.push(`Page ${page} (${token}) is outside 1–${total} and was skipped.`);
      return;
    }
    if (!pages.includes(page)) pages.push(page);
  };
  const pushSpan = (from: number, to: number, token: string) => {
    if (from > to) {
      errors.push(`Range "${token}" runs backwards.`);
      return;
    }
    for (let page = from; page <= to; page += 1) push(page, token);
  };
  const sectionPage = (pageInSection: number, sectionNo: number, token: string): number | null => {
    const section = sections[sectionNo - 1];
    if (!section) {
      errors.push(`Section ${sectionNo} (${token}) does not exist.`);
      return null;
    }
    if (pageInSection < 1 || pageInSection > section.pageCount) {
      warnings.push(
        `Page ${pageInSection} of section ${sectionNo} (${token}) is outside the section and was skipped.`,
      );
      return null;
    }
    return section.startPage + pageInSection - 1;
  };

  for (const rawToken of spec.split(',')) {
    const token = rawToken.trim().toLowerCase().replace(/\s+/g, '');
    if (!token) continue;
    let match = token.match(/^s(\d+)$/);
    if (match) {
      const section = sections[Number(match[1]) - 1];
      if (!section) errors.push(`Section ${match[1]} (${token}) does not exist.`);
      else pushSpan(section.startPage, section.startPage + section.pageCount - 1, token);
      continue;
    }
    match = token.match(/^p(\d+)s(\d+)-p(\d+)s(\d+)$/);
    if (match) {
      const from = sectionPage(Number(match[1]), Number(match[2]), token);
      const to = sectionPage(Number(match[3]), Number(match[4]), token);
      if (from !== null && to !== null) pushSpan(from, to, token);
      continue;
    }
    match = token.match(/^p(\d+)s(\d+)$/);
    if (match) {
      const page = sectionPage(Number(match[1]), Number(match[2]), token);
      if (page !== null) push(page, token);
      continue;
    }
    match = token.match(/^(\d*)-(\d*)$/);
    if (match && (match[1] || match[2])) {
      pushSpan(match[1] ? Number(match[1]) : 1, match[2] ? Number(match[2]) : total, token);
      continue;
    }
    match = token.match(/^(\d+)$/);
    if (match) {
      push(Number(match[1]), token);
      continue;
    }
    errors.push(
      `"${rawToken.trim()}" is not a page, range or section page (try 1,3,5-12 or p1s2).`,
    );
  }
  if (!spec.trim()) errors.push('Enter a page range, for example 1,3,5-12 or p1s2.');
  return { pages, errors, warnings };
}
