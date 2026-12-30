import type { SquiggleKind } from './core-editing';

/** Classify an inline proofing issue into Word's squiggle kinds. */
export function squiggleKind(category: string): SquiggleKind {
  if (/spell|typo|dictionary/i.test(category)) return 'spelling';
  if (/style|clarity|concise|formal/i.test(category)) return 'style';
  return 'grammar';
}
