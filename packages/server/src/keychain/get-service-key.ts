import { serviceKeys } from '@dockflow/client/db/tables/service-keys';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import type { ServiceKeyService } from '@dockflow/plugin-keychain/functions/service-keys/service-key-types';
import { and, eq } from 'drizzle-orm';
import { serviceKeys } from '../db/tables/service-keys';
import { decryptPassword } from '../db-drivers';
import { requireDb } from '../require-db';

export interface StoredServiceKey {
  value: string;
  config: unknown;
}

/**
 * The account's decrypted service key, or null when none is saved
 * (or the stored ciphertext no longer decrypts — treated as unset so
 * callers fall back honestly instead of crashing). Server-only: the
 * plaintext never crosses a procedure boundary.
 */
export async function getServiceKey(
  userId: string,
  service: ServiceKeyService,
): Promise<StoredServiceKey | null> {
  let row: typeof serviceKeys.$inferSelect | undefined;
  try {
    const db = requireDb();
    [row] = await db
      .select()
      .from(serviceKeys)
      .where(and(eq(serviceKeys.userId, userId), eq(serviceKeys.service, service)))
      .limit(1);
  } catch (error) {
    reportCaughtError('get service key', error);
    return null;
  }
  if (!row) return null;
  try {
    return { value: decryptPassword(row.valueEncrypted), config: row.config };
  } catch (error) {
    ignoreCaughtError(
      'get service key',
      error,
      'optional status query; the fallback reports unknown',
    );
    return null;
  }
}
