import type { dbConnections } from '../../db/schema';

export type ConnectionRow = typeof dbConnections.$inferSelect;
