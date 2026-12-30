import { defineConfig } from 'drizzle-kit';
import { migratorUrl } from './packages/client/src/db/migrator-url';

export default defineConfig({
  dialect: 'postgresql',
  // Tables live in the app/auth/system namespaces (migration 0064);
  // public holds only extension objects drizzle-kit must not manage.
  schemaFilter: ['app', 'auth', 'system'],
  schema: ['./packages/client/src/db/schema.ts', './packages/client/src/db/auth-schema.ts'],
  out: './packages/server/src/db/migrations',
  dbCredentials: {
    // Migrations run as the migrator role (table owner) when configured;
    // the app pool keeps using DATABASE_URL as the non-owner app role
    // (.agents/notes/requirements/database.md §5). Falls back to DATABASE_URL for
    // single-role local dev. Session runs in UTC as
    // `dockflow-migrator` (database.md §13/§21, `migratorUrl`).
    url: migratorUrl(process.env),
  },
});
