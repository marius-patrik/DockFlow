import { PAPER_SIZES_MM, type PageSetup } from './schematic-graphics-types';

export function defaultPageSetup(paper = 'A4'): PageSetup {
  return {
    paper: PAPER_SIZES_MM[paper] ? paper : 'A4',
    portrait: false,
    marginsMm: 10,
    titleBlock: { title: '', date: '', revision: '', company: '', comments: [] },
  };
}
