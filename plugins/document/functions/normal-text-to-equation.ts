import { equationLinear } from './equation-linear';
import { GLYPH_TO_COMMAND } from './equations';

export function normalTextToEquation(text: string): string {
  if (text.includes('\\')) return equationLinear(text);
  return [...text].map((char) => GLYPH_TO_COMMAND[char] ?? char).join('');
}
