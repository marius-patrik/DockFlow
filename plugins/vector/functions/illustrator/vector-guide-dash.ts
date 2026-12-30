import type { VectorPreferences } from './workspace';

/** Guide dash pattern: dots preference wins, else the document style. */
export function vectorGuideDash(prefs: VectorPreferences, docStyle: string): string | undefined {
  if (prefs.guidesGrid.guideStyle === 'dots') return '0.1 4';
  return docStyle === 'dashed' ? '6 4' : undefined;
}
