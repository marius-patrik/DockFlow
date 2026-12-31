import type { Rec } from './core-engine';

export const rec = (v: unknown): Rec => (v && typeof v === 'object' ? (v as Rec) : {});
