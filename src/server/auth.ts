import { sign } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { count } from 'drizzle-orm';
import { getDb } from '../db';
import * as authSchema from '../db/auth-schema';
import { decideSignupAllowed } from './decide-signup-allowed';
import { resolveServerConfig } from './resolve-server-config';

const db = getDb();
if (!db) {
  throw new Error('DATABASE_URL is required for Better Auth');
}

/** Resolved once at startup; invalid/unsafe env fails fast here. */
export const serverConfig = resolveServerConfig(process.env);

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
const appleSecret = appleClientSecret();
const appleConfigured = Boolean(process.env.APPLE_CLIENT_ID && appleSecret);

export const configuredProviders = {
  github: githubConfigured,
  google: googleConfigured,
  apple: appleConfigured,
} as const;

export const auth = betterAuth({
  appName: 'Dockflow',
  baseURL: serverConfig.publicUrl,
  secret: serverConfig.authSecret,
  trustedOrigins: serverConfig.trustedOrigins,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: authSchema,
  }),
  emailAndPassword: {
    enabled: true,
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
            mode: serverConfig.signupMode,
            existingUserCount: row?.value ?? 0,
            email: newUser.email,
            ownerEmail: serverConfig.ownerEmail,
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

export type Session = typeof auth.$Infer.Session;
