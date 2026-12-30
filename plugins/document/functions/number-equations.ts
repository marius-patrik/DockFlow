import { equationNumberLabel } from './equation-number-label';
import type { EquationNumberingOptions } from './equations';
import { normalizeEquationNumbering } from './normalize-equation-numbering';

export function numberEquations(
  sources: string[],
  options?: unknown,
): Array<{ source: string; label: string; position: EquationNumberingOptions['position'] }> {
  const numbering = normalizeEquationNumbering(options);
  return sources.slice(0, 1000).map((source, index) => ({
    source,
    label: equationNumberLabel(index, numbering),
    position: numbering.position,
  }));
}
