import type { HeaderFooterConfig, PageSetup } from '@dockflow/lib/document-types';
import { normalizeHeaderFooter } from './normalize-header-footer';

/** Write a config into a page setup, syncing the legacy summary fields. */
export function withHeaderFooter<T extends PageSetup>(setup: T, config: HeaderFooterConfig): T {
  const normalized = normalizeHeaderFooter(config, setup);
  return {
    ...setup,
    headerFooter: normalized,
    header: normalized.header.center,
    footer: normalized.footer.center,
    pageNumbers: normalized.pageNumber.enabled,
  };
}
