/** Numeric index read: out-of-range reads as 0, so this renderer is
 * clean under noUncheckedIndexedAccess. */
export const num = (values: ArrayLike<number>, index: number): number => values[index] ?? 0;
