import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: ['./packages/client/src/db/schema.ts', './packages/client/src/db/auth-schema.ts'],
  out: './packages/server/src/db/migrations',
  dbCredentials: {
    // Migrations run as the migrator role (table owner) when configured;
    // the app pool keeps using DATABASE_URL as the non-owner app role
    // (.agents/notes/requirements/database.md §5). Falls back to DATABASE_URL for
    // single-role local dev.
    url:
      process.env.MIGRATION_DATABASE_URL ??
      process.env.DATABASE_URL ??
      'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow',
  },
});
