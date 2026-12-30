import { convertMath } from './convert-math';

export function equationPreview(source: string): string {
  return convertMath(source, 'preview');
}
