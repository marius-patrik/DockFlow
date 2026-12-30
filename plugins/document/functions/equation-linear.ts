import { latexToEquation } from './latex-to-equation';

export function equationLinear(source: string): string {
  return latexToEquation(source).replace(/\s+/g, ' ').trim();
}
