/**
 * Copy of `value` without its `undefined`-valued keys. Boundary
 * helper for exactOptionalPropertyTypes: inputs assembled from zod
 * optionals carry explicit `undefined`, while external APIs
 * (Octokit) type those fields as plain optional — omitting the key
 * is both the type-correct and the wire-correct form. Shallow:
 * nested objects keep their own undefined keys.
 */
export type OmitUndefined<T> = {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
} & {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
};

/**
 * `Partial<T>` that also accepts explicit `undefined` values — the
 * shape zod optionals and spread-assembled patches actually produce
 * under exactOptionalPropertyTypes.
 */
export type PartialUndefined<T> = { [K in keyof T]?: T[K] | undefined };

export function omitUndefined<T extends Record<string, unknown>>(value: T): OmitUndefined<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as OmitUndefined<T>;
}
