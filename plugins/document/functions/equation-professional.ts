import { equationLinear } from './equation-linear';
import { equationPreview } from './symbols';

export function equationProfessional(source: string): string {
  return equationPreview(equationLinear(source));
}
