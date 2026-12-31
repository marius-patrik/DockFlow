import type { OutlineEntry } from './view';

/** Estimated page breaks: one page per ~45 lines / 500 words. */
export function pageEstimates(entries: OutlineEntry[], wordsPerPage = 500) {
  const pages: Array<{ page: number; startIndex: number; heading: string }> = [];
  let words = 0;
  let page = 1;
  let startIndex = 0;
  let heading = '';
  for (const entry of entries) {
    if (entry.level === 1 && !heading) heading = entry.text;
    words += entry.text.split(/\s+/).filter(Boolean).length;
    if (words >= wordsPerPage) {
      pages.push({ page, startIndex, heading });
      page += 1;
      startIndex = entry.index + 1;
      heading = '';
      words = 0;
    }
  }
  pages.push({ page, startIndex, heading });
  return pages;
}
