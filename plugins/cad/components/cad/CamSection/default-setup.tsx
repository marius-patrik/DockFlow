import type { CadCamSetup } from '../../../functions/cad-types';
import { defaultOperation } from './default-operation';
import { uid } from './uid';

export function defaultSetup(): CadCamSetup {
  return {
    id: uid('setup'),
    name: 'Setup 1',
    stock: { kind: 'from-body', sizeMm: [54, 34, 12], offsetMm: [2, 2, 2] },
    wcs: { originMm: [0, 0, 0], axes: 'xyz', offsetCode: 'G54' },
    machineId: 'mill-3axis',
    materialId: 'aluminium-6061',
    fixtureName: 'Vice',
    operations: [defaultOperation('face', 'em10-flat'), defaultOperation('pocket', 'em6-flat')],
  };
}
