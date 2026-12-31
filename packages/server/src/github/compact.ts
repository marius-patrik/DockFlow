/** Drop null/undefined entries (GraphQL connection nodes), narrowing the type. */
export const compact = <T>(items: Array<T | null | undefined>): T[] =>
  items.filter((item): item is T => item != null);
