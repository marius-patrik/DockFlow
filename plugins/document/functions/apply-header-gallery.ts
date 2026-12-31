import type { HeaderFooterConfig } from '@dockflow/lib/document-types';
import { HEADER_GALLERY } from './header-footer';

export function applyHeaderGallery(
  config: HeaderFooterConfig,
  entryId: string,
): HeaderFooterConfig {
  const entry = HEADER_GALLERY.find((item) => item.id === entryId);
  return entry ? { ...config, header: { ...entry.zones } } : config;
}
