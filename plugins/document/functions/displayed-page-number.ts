import type { HeaderFooterConfig } from '@dockflow/lib/document-types';

/** Displayed page number for a physical page (startAt offset applied). */
export function displayedPageNumber(config: HeaderFooterConfig, physicalPage: number): number {
  const start = config.pageNumber.startAt;
  return start === null ? physicalPage : start + physicalPage - 1;
}
