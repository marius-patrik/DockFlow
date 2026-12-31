import type { CharacterAttrs } from './model';

export const leadingOf = (c: CharacterAttrs) => (c.leading > 0 ? c.leading : c.fontSize * 1.2);
