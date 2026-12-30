import type { HeaderFooterConfig } from '@/lib/document-types';

export function removePageNumbers(config: HeaderFooterConfig): HeaderFooterConfig {
  return { ...config, pageNumber: { ...config.pageNumber, enabled: false } };
}
