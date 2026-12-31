import { convertMath } from './convert-math';

export function equationTypst(source: string): string {
  return convertMath(source, 'typst');
}
