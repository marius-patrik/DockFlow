import { documentHostState } from './document-host-state';
import type { DocumentHost } from './document-host-types';

/** Register (merge) the client document host. Called by the client
 * glue before the Document panel module loads. */
export function registerDocumentHost(partial: Partial<DocumentHost>): void {
  documentHostState.host = { ...documentHostState.host, ...partial };
}
