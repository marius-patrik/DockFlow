import { documentHostState } from './document-host-state';
import type { DocumentHost } from './document-host-types';

/** The registered document host, or the signed-out defaults. */
export function getDocumentHost(): DocumentHost {
  return documentHostState.host;
}
