import type { createAuth } from './auth-create-auth';

export const githubConfigured = Boolean(
  process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET,
);

export const googleConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);

// with no DATABASE_URL/.env; auth is constructed on first real use).
export const appleConfigured = Boolean(
  process.env.APPLE_CLIENT_ID &&
    (process.env.APPLE_CLIENT_SECRET ||
      (process.env.APPLE_TEAM_ID && process.env.APPLE_KEY_ID && process.env.APPLE_PRIVATE_KEY)),
);

export const configuredProviders = {
  github: githubConfigured,
  google: googleConfigured,
  apple: appleConfigured,
} as const;

export type Session = ReturnType<typeof createAuth>['$Infer']['Session'];
