import type { EquationOptions } from './equations';

export function applyOperatorSpacing(
  source: string,
  spacing: EquationOptions['operatorSpacing'],
): string {
  const pad = spacing === 'tight' ? '' : spacing === 'wide' ? '  ' : ' ';
  return source
    .replace(/\s*([=+\-<>])\s*/g, `${pad}$1${pad}`)
    .replace(/[ ]{3,}/g, '  ')
    .trim();
}
