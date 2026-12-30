import type { CadDesign, CadPhysicalMaterial, CadSimulationStudy } from '../../cad-types';
import { bodyMaterial } from '../body-material';
import { findMaterial } from '../find-material';

export function studyMaterial(design: CadDesign, study: CadSimulationStudy): CadPhysicalMaterial {
  const material = study.materialId ? findMaterial(design, study.materialId) : bodyMaterial(design);
  if (!material) {
    throw new Error(
      'simulation needs a physical material: assign one in Materials (§10) or set study.materialId',
    );
  }
  return material;
}
