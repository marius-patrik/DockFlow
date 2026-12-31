import type { DocumentStyle } from '@dockflow/plugin-document/functions/styles';
import { catalogueState } from './active-catalogue';

export function getActiveCatalogue(): DocumentStyle[] {
  return catalogueState.current;
}
