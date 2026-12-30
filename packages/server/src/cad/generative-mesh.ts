import type { CadDesign } from '@dockflow/client/lib/cad-types';
import { simulationMesh } from './simulation-mesh';

export async function generativeMesh(userId: string, document: CadDesign) {
  return simulationMesh(userId, document, {
    id: 'generative',
    name: 'generative',
    type: 'static',
  });
}
