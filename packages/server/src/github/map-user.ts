import type { OctoUser } from './github-mappers';

export const mapUser = (user: OctoUser) =>
  user && 'login' in user && user.login
    ? { login: user.login, avatarUrl: user.avatar_url ?? '' }
    : null;
