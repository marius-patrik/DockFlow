import type { DocumentStyle } from '@dockflow/client/lib/document/styles';
import { catalogueState } from './active-catalogue';

export function setActiveCatalogue(next: DocumentStyle[]): void {
  catalogueState.current = next;
}
