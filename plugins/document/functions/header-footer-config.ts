import type { HeaderFooterConfig, PageSetup } from '@dockflow/lib/document-types';
import { normalizeHeaderFooter } from './normalize-header-footer';

/** The effective config for a page setup (stored or legacy-derived). */
export function headerFooterConfig(setup: PageSetup): HeaderFooterConfig {
  return normalizeHeaderFooter(setup.headerFooter, setup);
}
