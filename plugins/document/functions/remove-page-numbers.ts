import type { HeaderFooterConfig } from '@dockflow/lib/document-types';

export function removePageNumbers(config: HeaderFooterConfig): HeaderFooterConfig {
  return { ...config, pageNumber: { ...config.pageNumber, enabled: false } };
}
