import { index, integer, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { parentWorkspaceIdColumn } from '../workspace-id-column';
import { sshHosts } from './ssh-hosts';

/** Selected host per user; hostId null = Local (the default). */
export const userActiveHost = appSchema.table(
  'user_active_host',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    hostId: integer('host_id').references(() => sshHosts.id, { onDelete: 'set null' }),
    // Expand phase (row 9): parent-derived workspace, stamped from the
    // host by trigger (the owner's personal workspace while hostId is
    // null = Local); composite FK rides the NOT NULL flip.
    workspaceId: parentWorkspaceIdColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('user_active_host_workspace_idx').on(table.workspaceId, table.userId),
    index('user_active_host_host_idx').on(table.hostId),
  ],
);
