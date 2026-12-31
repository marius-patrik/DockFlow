import type { Hb } from './illustrator-text';

let hbPromise: Promise<Hb> | null = null;

export const loadHb = () => (hbPromise ??= import('harfbuzzjs'));
