import type {
  HandoutCell,
  HandoutOrder,
  HandoutPerPage,
} from '@dockflow/plugin-slide/functions/slide-print';
import { handoutGrid } from './handout-grid';

/** Lay slides out on handout pages. Horizontal order fills across each
 * row first; vertical order fills down each column first, as in
 * PowerPoint's handout order option. The last page may be partial. */
export function handoutPages(
  slides: number[],
  perPage: HandoutPerPage,
  order: HandoutOrder = 'horizontal',
): HandoutCell[][] {
  const { rows, cols } = handoutGrid(perPage);
  const pages: HandoutCell[][] = [];
  for (let start = 0; start < slides.length; start += perPage) {
    const page: HandoutCell[] = [];
    slides.slice(start, start + perPage).forEach((slide, index) => {
      const row = order === 'horizontal' ? Math.floor(index / cols) : index % rows;
      const col = order === 'horizontal' ? index % cols : Math.floor(index / rows);
      page.push({ slide, row, col });
    });
    pages.push(page);
  }
  return pages;
}
