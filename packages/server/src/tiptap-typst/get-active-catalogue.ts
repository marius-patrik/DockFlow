import type { DocumentStyle } from '@dockflow/client/lib/document/styles';
import { catalogueState } from './active-catalogue';

export function getActiveCatalogue(): DocumentStyle[] {
  return catalogueState.current;
}
