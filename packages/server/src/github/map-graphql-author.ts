import type { GraphqlAuthor } from './github-mappers';

export const mapGraphqlAuthor = (author: GraphqlAuthor | undefined) =>
  author ? { login: author.login, avatarUrl: author.avatarUrl } : null;
