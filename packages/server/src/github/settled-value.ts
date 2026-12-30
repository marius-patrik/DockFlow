/** Value of a settled promise, or the fallback when it rejected. */
export const settledValue = <T>(result: PromiseSettledResult<T>, fallback: T): T =>
  result.status === 'fulfilled' ? result.value : fallback;
