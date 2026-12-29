import { defineConfig } from 'drizzle-kit';
import { migratorUrl } from './src/db/migrator-url';

export default defineConfig({
  dialect: 'postgresql',
  schema: ['./src/db/schema.ts', './src/db/auth-schema.ts'],
  out: './src/server/db/migrations',
  dbCredentials: {
    // Migrations run as the migrator role (table owner) when configured;
    // the app pool keeps using DATABASE_URL as the non-owner app role
    // (.agents/notes/requirements/database.md §5). Falls back to DATABASE_URL for
    // single-role local dev. Session runs in UTC as
    // `dockflow-migrator` (database.md §13/§21, `migratorUrl`).
    url: migratorUrl(process.env),
  },
});
