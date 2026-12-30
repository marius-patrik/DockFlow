/** Numeric index read: out-of-range (malformed mesh/study) reads as 0,
 * so this engine is clean under noUncheckedIndexedAccess. */
export const num = (values: ArrayLike<number>, index: number): number => values[index] ?? 0;
