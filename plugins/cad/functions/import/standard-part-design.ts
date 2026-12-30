import { type CadDesign, defaultCadDesign } from '../../cad-types';
import { standardPartFeatures } from './standard-part-features';

export function standardPartDesign(partId: string, size: string, lengthMm = 20): CadDesign {
  const { features } = standardPartFeatures(partId, size, lengthMm);
  return { ...defaultCadDesign(), features };
}
