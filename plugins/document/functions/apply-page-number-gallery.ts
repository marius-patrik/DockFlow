import type { HeaderFooterConfig } from '@dockflow/lib/document-types';
import { PAGE_NUMBER_GALLERY } from './header-footer';

export function applyPageNumberGallery(
  config: HeaderFooterConfig,
  entryId: string,
): HeaderFooterConfig {
  const entry = PAGE_NUMBER_GALLERY.find((item) => item.id === entryId);
  return entry
    ? { ...config, pageNumber: { ...config.pageNumber, ...entry.pageNumber, enabled: true } }
    : config;
}
