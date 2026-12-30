import type { CadDesign } from '@dockflow/client/lib/cad-types';
import { prepareDesignWithReport } from './prepare-design-with-report';

export function prepareDesign(document: CadDesign): CadDesign {
  return prepareDesignWithReport(document).document;
}
