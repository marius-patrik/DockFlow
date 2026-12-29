import type { dbConnections } from '@dockflow/client/db/schema';

export type ConnectionRow = typeof dbConnections.$inferSelect;
