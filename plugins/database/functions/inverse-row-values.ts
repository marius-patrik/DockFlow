/** Inverse values restoring a row edit: only keys the edit changed. */
export function inverseRowValues(
  before: Record<string, unknown>,
  values: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.keys(values)
      .filter((key) => key in before)
      .map((key) => [key, before[key]]),
  );
}
