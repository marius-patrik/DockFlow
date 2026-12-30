import { sign } from 'node:crypto';
import { passkey } from '@better-auth/passkey';
import * as authSchema from '@dockflow/client/db/auth-schema';
import { getDb } from '@dockflow/client/db/index';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { twoFactor } from 'better-auth/plugins';
import { count } from 'drizzle-orm';
import { acceptInviteForNewUser } from './accept-invite-signup';
import { decideSignupAllowed } from './decide-signup-allowed';
import { peekInviteSignupGrant } from './peek-invite-signup-grant';
import { type PasskeyConfig, resolvePasskeyConfig } from './resolve-passkey-config';
import { resolveServerConfig, type ServerConfig } from './resolve-server-config';

let serverConfigInstance: ServerConfig | undefined;

/**
 * Lazy server-config singleton. Resolving config validates env and
 * throws on invalid/unsafe values (e.g. production or a non-loopback
 * bind without BETTER_AUTH_SECRET), so it must not run at import time:
 * CI smokes import auth/the tRPC router with no DATABASE_URL/.env just
 * to enumerate procedures (#351). The API server calls this (and
 * getAuth()) at startup, so a real deployment still fails fast.
 */
export function getServerConfig(): ServerConfig {
  serverConfigInstance ??= resolveServerConfig(process.env);
  return serverConfigInstance;
}

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

/**
 * Apple does not issue a static client secret: it is an ES256 JWT signed
 * with the .p8 key from the Apple Developer portal. Generate it at startup
 * from APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY, or accept a
 * pre-generated APPLE_CLIENT_SECRET.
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

// Passkeys bind to one RP ID (registrable domain), never hardcoded:
// explicit PASSKEY_RP_ID/PASSKEY_ORIGIN win, otherwise the config
// derives from the deployment's trusted https origins
// (resolve-passkey-config.ts, TODO row 150). Lazy like server config:
// resolving validates env, so import stays side-effect free.
let passkeyConfigInstance: PasskeyConfig | undefined;
let passkeyConfigResolved = false;
export function getPasskeyConfig(): PasskeyConfig | undefined {
  if (!passkeyConfigResolved) {
    passkeyConfigInstance = resolvePasskeyConfig(process.env, getServerConfig());
    passkeyConfigResolved = true;
  }
  return passkeyConfigInstance;
}

export const configuredProviders = {
  github: githubConfigured,
  google: googleConfigured,
  apple: appleConfigured,
} as const;

function createAuth() {
  const db = getDb();
  if (!db) {
    throw new Error('DATABASE_URL is required for Better Auth');
  }
  const appleSecret = appleClientSecret();
  const serverConfig = getServerConfig();
  const passkeyConfig = getPasskeyConfig();
  return betterAuth({
    appName: 'Dockflow',
    baseURL: serverConfig.publicUrl,
    secret: serverConfig.authSecret,
    trustedOrigins: serverConfig.trustedOrigins,
    advanced: {
      // Cross-site remote clients need SameSite=None; Secure or the
      // browser withholds the session cookie (derived/overridable in
      // resolve-server-config.ts; CSRF origin checks live in cors.ts).
      defaultCookieAttributes: {
        sameSite: serverConfig.cookieSameSite,
        secure: serverConfig.cookieSecure,
        httpOnly: true,
      },
    },
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: authSchema,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    session: {
      // Signed cookie cache: getSession (every tRPC request, incl. the
      // 2s mcp.pendingUiCommands poll) must not hit Postgres each time —
      // under DB load that lookup timed out and 500'd the poll
      // (2026-12-28). 5 min revocation lag is the trade-off.
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    // TOTP + backup codes (.agents/notes/requirements/login-2fa.md). Email OTP stays
    // off: no mail sender is configured, so it would fake a channel.
    plugins: [
      twoFactor({ issuer: 'Dockflow' }),
      ...(passkeyConfig
        ? [
            passkey({
              rpID: passkeyConfig.rpId,
              rpName: 'Dockflow',
              origin: passkeyConfig.origins,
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
          // A valid workspace invite grant also admits registration
          // (PLAN row 61; host login is the gate, invite links work).
          before: async (newUser) => {
            const [row] = await db.select({ value: count() }).from(authSchema.user);
            const allowed = decideSignupAllowed({
              mode: serverConfig.signupMode,
              existingUserCount: row?.value ?? 0,
              email: newUser.email,
              ownerEmail: serverConfig.ownerEmail,
              hasInviteGrant: peekInviteSignupGrant(newUser.email) !== null,
            });
            if (!allowed) {
              throw new APIError('FORBIDDEN', {
                code: 'SIGNUP_CLOSED',
                message:
                  'Sign-up is closed on this server — an account already exists. Sign in instead, or ask the server owner for an invite.',
              });
            }
            return undefined;
          },
          // Join the inviting workspace at the invited role. Failure
          // here never un-creates the account: the client still holds
          // the invite token and the normal accept path reports the
          // exact error.
          after: async (newUser) => {
            try {
              await acceptInviteForNewUser(db, newUser);
            } catch (error) {
              console.error('invite acceptance after sign-up failed', error);
            }
          },
        },
      },
    },
    user: {
      additionalFields: {
        // Read-only on the session user; clients cannot set it at
        // sign-up or profile update (.agents/notes/plans/host-access.md).
        hostAccess: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
        role: {
          type: 'string',
          required: false,
          defaultValue: 'member',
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
              scope: ['read:user', 'user:email', 'repo', 'read:org', 'workflow', 'project'],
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

export type Session = ReturnType<typeof createAuth>['$Infer']['Session'];
