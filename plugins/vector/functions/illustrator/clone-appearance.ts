import type { Appearance } from './model';

// --- Stack operations -----------------------------------------------------
export const cloneAppearance = (appearance: Appearance): Appearance => structuredClone(appearance);
