import { sign } from 'node:crypto';
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { twoFactor } from 'better-auth/plugins';
import { count } from 'drizzle-orm';
import { getDb } from '../db';
import * as authSchema from '../db/auth-schema';
import { decideSignupAllowed } from './decide-signup-allowed';
import { resolveServerConfig, type ServerConfig } from './resolve-server-config';

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

/**
 * Apple does not issue a static client secret: it is an ES256 JWT signed
 * with the .p8 key from the Apple Developer portal. Generate it in
 * createAuth() from APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY, or
 * accept a pre-generated APPLE_CLIENT_SECRET.
 */
function appleClientSecret(): string | undefined {
  if (process.env.APPLE_CLIENT_SECRET) return process.env.APPLE_CLIENT_SECRET;
  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.APPLE_KEY_ID;
  const privateKey = process.env.APPLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const clientId = process.env.APPLE_CLIENT_ID;
  if (!teamId || !keyId || !privateKey || !clientId) return undefined;

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId }));
  const payload = base64url(
    JSON.stringify({
      iss: teamId,
      iat: now,
      exp: now + 60 * 60 * 24 * 180,
      aud: 'https://appleid.apple.com',
      sub: clientId,
    }),
  );
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${header}.${payload}.${base64url(signature)}`;
}

const githubConfigured = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
// Presence only: signing the Apple secret happens in createAuth(), so
// importing this module never throws (CI smokes import the tRPC router
// with no DATABASE_URL/.env; auth is constructed on first real use).
const appleConfigured = Boolean(
  process.env.APPLE_CLIENT_ID &&
    (process.env.APPLE_CLIENT_SECRET ||
      (process.env.APPLE_TEAM_ID && process.env.APPLE_KEY_ID && process.env.APPLE_PRIVATE_KEY)),
);

// Passkeys bind to one RP ID (registrable domain); env-configured and
// off until both are set, never hardcoded (docs/plans/passkeys.md D2).
const passkeyRpId = process.env.PASSKEY_RP_ID?.trim();
const passkeyOrigins = process.env.PASSKEY_ORIGIN?.split(',')
  .map((o) => o.trim())
  .filter(Boolean);
export const passkeyConfigured = Boolean(passkeyRpId && passkeyOrigins?.length);

export const configuredProviders = {
  github: githubConfigured,
  google: googleConfigured,
  apple: appleConfigured,
} as const;

let resolvedServerConfig: ServerConfig | undefined;

function getServerConfig(): ServerConfig {
  resolvedServerConfig ??= resolveServerConfig(process.env);
  return resolvedServerConfig;
}

/**
 * Resolved on first access, then cached; invalid/unsafe env fails fast
 * at that point (the API server reads it at startup). Deferring
 * resolution keeps importing this module side-effect free, matching
 * the lazy auth singleton below.
 */
export const serverConfig: ServerConfig = new Proxy({} as ServerConfig, {
  get: (_target, property) => Reflect.get(getServerConfig(), property),
  has: (_target, property) => Reflect.has(getServerConfig(), property),
  ownKeys: () => Reflect.ownKeys(getServerConfig()),
  getOwnPropertyDescriptor: (_target, property) => {
    const descriptor = Reflect.getOwnPropertyDescriptor(getServerConfig(), property);
    return descriptor ? { ...descriptor, configurable: true } : undefined;
  },
});

function createAuth() {
  const db = getDb();
  if (!db) {
    throw new Error('DATABASE_URL is required for Better Auth');
  }
  const config = getServerConfig();
  const appleSecret = appleClientSecret();
  return betterAuth({
    appName: 'Dockflow',
    baseURL: config.publicUrl,
    secret: config.authSecret,
    trustedOrigins: config.trustedOrigins,
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: authSchema,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    // TOTP + backup codes (docs/plans/login-2fa.md). Email OTP stays
    // off: no mail sender is configured, so it would fake a channel.
    plugins: [
      twoFactor({ issuer: 'Dockflow' }),
      ...(passkeyConfigured
        ? [
            passkey({
              rpID: passkeyRpId as string,
              rpName: 'Dockflow',
              origin: passkeyOrigins as string[],
              registration: { requireSession: true },
            }),
          ]
        : []),
    ],
    rateLimit: {
      enabled: true,
      window: 60,
      max: 30,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 60, max: 10 },
        '/two-factor/verify-totp': { window: 60, max: 10 },
        '/two-factor/verify-backup-code': { window: 60, max: 10 },
        '/passkey/verify-authentication': { window: 60, max: 10 },
        '/passkey/verify-registration': { window: 60, max: 10 },
        '/passkey/generate-authenticate-options': { window: 60, max: 20 },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // Sign-up guard (slice 2B): covers email and social sign-up.
          // Returning false refuses the new account; the first account
          // is the machine owner, so bootstrap closes after it exists.
          before: async (newUser) => {
            const [row] = await db.select({ value: count() }).from(authSchema.user);
            const allowed = decideSignupAllowed({
              mode: config.signupMode,
              existingUserCount: row?.value ?? 0,
              email: newUser.email,
              ownerEmail: config.ownerEmail,
            });
            return allowed ? undefined : false;
          },
        },
      },
    },
    user: {
      additionalFields: {
        // Read-only on the session user; clients cannot set it at
        // sign-up or profile update (docs/plans/host-access.md).
        hostAccess: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
      },
    },
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ['github', 'google', 'apple'],
      },
    },
    socialProviders: {
      ...(githubConfigured
        ? {
            github: {
              clientId: process.env.GITHUB_CLIENT_ID as string,
              clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
              // repo/workflow let Dockflow actually use the GitHub API with
              // the stored token, not just sign the user in.
              scope: ['read:user', 'user:email', 'repo', 'read:org', 'workflow'],
            },
          }
        : {}),
      ...(googleConfigured
        ? {
            google: {
              clientId: process.env.GOOGLE_CLIENT_ID as string,
              clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
              accessType: 'offline' as const,
              prompt: 'consent',
              scope: [
                'https://www.googleapis.com/auth/drive.readonly',
                'https://www.googleapis.com/auth/calendar.readonly',
                'https://www.googleapis.com/auth/gmail.readonly',
              ],
            },
          }
        : {}),
      ...(appleConfigured
        ? {
            apple: {
              clientId: process.env.APPLE_CLIENT_ID as string,
              clientSecret: appleSecret as string,
              appBundleIdentifier: process.env.APPLE_APP_BUNDLE_ID,
            },
          }
        : {}),
    },
  });
}

let authInstance: ReturnType<typeof createAuth> | undefined;

/**
 * Lazy Better Auth singleton. Importing this module (directly or via the
 * tRPC router) must not require DATABASE_URL: CI smokes enumerate tRPC
 * procedures in CI with no .env. Construction — and the DATABASE_URL
 * requirement — happens on first use; the API server calls getAuth() at
 * startup so production still fails fast when unconfigured.
 */
export function getAuth(): ReturnType<typeof createAuth> {
  authInstance ??= createAuth();
  return authInstance;
}

/**
 * The same lazy singleton behind a delegating proxy, for callers that
 * import the instance directly: importing it constructs nothing, and
 * the first property access (handler, api, …) builds the singleton
 * exactly as getAuth() would.
 */
export const auth: ReturnType<typeof createAuth> = new Proxy({} as ReturnType<typeof createAuth>, {
  get: (_target, property) => {
    const instance = getAuth();
    const value: unknown = Reflect.get(instance, property, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
  has: (_target, property) => Reflect.has(getAuth(), property),
  ownKeys: () => Reflect.ownKeys(getAuth()),
  getOwnPropertyDescriptor: (_target, property) => {
    const descriptor = Reflect.getOwnPropertyDescriptor(getAuth(), property);
    return descriptor ? { ...descriptor, configurable: true } : undefined;
  },
});

export type Session = ReturnType<typeof createAuth>['$Infer']['Session'];
