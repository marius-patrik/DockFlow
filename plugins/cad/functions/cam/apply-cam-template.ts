import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { CadCamOperation, CadCamOperationTemplate } from '../cad-types';

export function applyCamTemplate(
  operation: CadCamOperation,
  template: CadCamOperationTemplate,
): CadCamOperation {
  return {
    ...operation,
    ...omitUndefined(template.params),
    id: operation.id,
    name: operation.name,
    kind: operation.kind,
    geometry: operation.geometry,
  };
}
