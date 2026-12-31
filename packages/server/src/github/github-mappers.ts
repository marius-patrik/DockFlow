export type OctoUser =
  | { login?: string | undefined; avatar_url?: string | undefined }
  | Record<string, never>
  | null
  | undefined;

export type GraphqlAuthor = { login: string; avatarUrl: string } | null;
