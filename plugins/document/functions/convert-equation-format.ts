import { equationLinear } from './equation-linear';
import { equationProfessional } from './equation-professional';
import type { EquationFormat } from './equations';

export function convertEquationFormat(source: string, format: EquationFormat): string {
  return format === 'linear' ? equationLinear(source) : equationProfessional(source);
}
