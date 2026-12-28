type OctoUser =
  | { login?: string | undefined; avatar_url?: string | undefined }
  | Record<string, never>
  | null
  | undefined;
export const mapUser = (user: OctoUser) =>
  user && 'login' in user && user.login
    ? { login: user.login, avatarUrl: user.avatar_url ?? '' }
    : null;
export const mapLabels = (
  labels: Array<string | { name?: string | undefined; color?: string | null }> | undefined,
) =>
  (labels ?? []).map((label) =>
    typeof label === 'string'
      ? { name: label, color: '888888' }
      : { name: label.name ?? '', color: label.color ?? '888888' },
  );

/** Value of a settled promise, or the fallback when it rejected. */
export const settledValue = <T>(result: PromiseSettledResult<T>, fallback: T): T =>
  result.status === 'fulfilled' ? result.value : fallback;

/** Drop null/undefined entries (GraphQL connection nodes), narrowing the type. */
export const compact = <T>(items: Array<T | null | undefined>): T[] =>
  items.filter((item): item is T => item != null);

export type GraphqlAuthor = { login: string; avatarUrl: string } | null;
export const mapGraphqlAuthor = (author: GraphqlAuthor | undefined) =>
  author ? { login: author.login, avatarUrl: author.avatarUrl } : null;
