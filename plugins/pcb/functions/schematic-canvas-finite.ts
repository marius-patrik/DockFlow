export const finite = (value: number, fallback = 0) => (Number.isFinite(value) ? value : fallback);
