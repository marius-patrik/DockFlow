import type { CadDesign } from '../cad-types';

/** Design-history toggle: capture (parametric) or direct modelling. */
export function setHistoryCapture(
  design: CadDesign,
  capture: boolean,
): { document: CadDesign; mode: 'parametric' | 'direct' } {
  return {
    mode: capture ? 'parametric' : 'direct',
    document: { ...design, historyCapture: capture },
  };
}
