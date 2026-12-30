import { CONTRACT_PAPER_CM } from './layout';
import {
  DEFAULT_PRINT_SETTINGS,
  PAGES_PER_SHEET,
  PAPER_NAMES,
  PAPER_SOURCES,
  PRINT_WHAT,
  PRINT_WHAT_TITLES,
  PRINTERS,
} from './printing';

export function printingCatalogue() {
  return {
    printers: PRINTERS,
    papers: PAPER_NAMES.map((paper) => ({ paper, ...CONTRACT_PAPER_CM[paper] })),
    sources: [...PAPER_SOURCES],
    rangeModes: ['all', 'current', 'custom'],
    pageFilters: ['all', 'odd', 'even'],
    printWhat: PRINT_WHAT.map((what) => ({ what, title: PRINT_WHAT_TITLES[what] })),
    duplexModes: ['one-sided', 'flip-long-edge', 'flip-short-edge'],
    pagesPerSheet: [...PAGES_PER_SHEET],
    defaults: DEFAULT_PRINT_SETTINGS,
  };
}
