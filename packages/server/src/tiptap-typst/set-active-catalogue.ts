import type { DocumentStyle } from '@dockflow/plugin-document/functions/styles';
import { catalogueState } from './active-catalogue';

export function setActiveCatalogue(next: DocumentStyle[]): void {
  catalogueState.current = next;
}
