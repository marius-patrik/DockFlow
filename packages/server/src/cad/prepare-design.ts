import type { CadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import { prepareDesignWithReport } from './prepare-design-with-report';

export function prepareDesign(document: CadDesign): CadDesign {
  return prepareDesignWithReport(document).document;
}
