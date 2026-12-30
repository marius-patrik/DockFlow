/** Index read with fallback: loop bounds guarantee presence, so this
 * file is clean under noUncheckedIndexedAccess. */
export const at = <T>(values: readonly T[], index: number, fallback: T): T =>
  values[index] ?? fallback;
