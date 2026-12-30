import type { HeaderFooterConfig } from '@dockflow/lib/document-types';
import { EMPTY_ZONES } from './header-footer';

export function removeHeader(config: HeaderFooterConfig): HeaderFooterConfig {
  return {
    ...config,
    header: { ...EMPTY_ZONES },
    firstPage: { ...config.firstPage, header: { ...EMPTY_ZONES } },
    evenPage: { ...config.evenPage, header: { ...EMPTY_ZONES } },
  };
}
