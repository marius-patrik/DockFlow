export const finite = (v: number, fallback: number): number => (Number.isFinite(v) ? v : fallback);
