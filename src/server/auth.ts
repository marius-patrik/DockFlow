import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { getDb } from '../db';
import * as authSchema from '../db/auth-schema';

const db = getDb();
if (!db) {
  throw new Error('DATABASE_URL is required for Better Auth');
}

export const auth = betterAuth({
  appName: 'Dockflow',
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://127.0.0.1:5173',
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: ['http://127.0.0.1:5173', 'http://127.0.0.1:3001'],
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: authSchema,
  }),
  emailAndPassword: {
    enabled: true,
  },
});

export type Session = typeof auth.$Infer.Session;
