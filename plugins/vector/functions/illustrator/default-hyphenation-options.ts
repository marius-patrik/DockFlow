import type { HyphenationOptions } from './model';

export const defaultHyphenationOptions = (): HyphenationOptions => ({
  wordsLongerThan: 5,
  afterFirst: 2,
  beforeLast: 2,
  hyphenLimit: 0,
  hyphenationZone: 18,
  slider: 0.5,
  hyphenateCapitalised: false,
});
