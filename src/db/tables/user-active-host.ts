import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { sshHosts } from './ssh-hosts';

/** Selected host per user; hostId null = Local (the default). */
export const userActiveHost = pgTable(
  'user_active_host',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    hostId: integer('host_id').references(() => sshHosts.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('user_active_host_host_idx').on(table.hostId)],
);
