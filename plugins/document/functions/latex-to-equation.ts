import { expandChemicalNotation } from './expand-chemical-notation';

export function latexToEquation(latex: string): string {
  return latex
    .trim()
    .replace(/^\$\$?|\$\$?$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .replace(/\\[dt]frac/g, '\\frac')
    .replace(/\\sfrac/g, '\\frac')
    .replace(/\\left\s*/g, '')
    .replace(/\\right\s*/g, '')
    .replace(/\\(?:,|;|:|!|quad|qquad|displaystyle|limits)\b/g, ' ')
    .replace(/\\text\{([^{}]*)\}/g, '$1')
    .replace(/\\ce\{([^{}]*)\}/g, (_match, inner: string) => expandChemicalNotation(inner))
    .trim();
}
