import { equationProfessional } from './equation-professional';

export function equationToNormalText(source: string): string {
  return equationProfessional(source);
}
