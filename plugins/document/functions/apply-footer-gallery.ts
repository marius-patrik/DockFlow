import type { HeaderFooterConfig } from '@dockflow/lib/document-types';
import { FOOTER_GALLERY } from './header-footer';

export function applyFooterGallery(
  config: HeaderFooterConfig,
  entryId: string,
): HeaderFooterConfig {
  const entry = FOOTER_GALLERY.find((item) => item.id === entryId);
  return entry ? { ...config, footer: { ...entry.zones } } : config;
}
