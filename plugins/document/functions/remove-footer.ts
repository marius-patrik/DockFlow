import type { HeaderFooterConfig } from '@dockflow/lib/document-types';
import { EMPTY_ZONES } from './header-footer';

export function removeFooter(config: HeaderFooterConfig): HeaderFooterConfig {
  return {
    ...config,
    footer: { ...EMPTY_ZONES },
    firstPage: { ...config.firstPage, footer: { ...EMPTY_ZONES } },
    evenPage: { ...config.evenPage, footer: { ...EMPTY_ZONES } },
  };
}
