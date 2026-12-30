import { serviceKeys } from '@dockflow/client/db/tables/service-keys';
import type { ProviderCredentials } from '@dockflow/client/lib/video-subtitles';
import { encodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/encode-opensubtitles-credential';
import { openSubtitlesConfigRecord } from '@dockflow/plugin-keychain/functions/service-keys/opensubtitles-config-record';
import { serviceKeyHint } from '@dockflow/plugin-keychain/functions/service-keys/service-key-hint';
import { and, eq } from 'drizzle-orm';
import { serviceKeys } from '../db/tables/service-keys';
import { encryptPassword } from '../db-drivers';
import { requireDb } from '../require-db';

/**
 * Persist the account's OpenSubtitles credentials as its Keychain
 * service key: API key + password encrypted per user, username as
 * non-secret config. All-empty credentials remove the row. Plaintext
 * never leaves the server.
 */
export async function storeOpenSubtitlesCredentials(
  userId: string,
  credentials: ProviderCredentials,
): Promise<void> {
  const db = requireDb();
  if (!credentials.apiKey && !credentials.username && !credentials.password) {
    await db
      .delete(serviceKeys)
      .where(and(eq(serviceKeys.userId, userId), eq(serviceKeys.service, 'opensubtitles')));
    return;
  }
  const now = new Date();
  const values = {
    userId,
    service: 'opensubtitles',
    valueEncrypted: encryptPassword(
      encodeOpenSubtitlesCredential({
        ...(credentials.apiKey ? { apiKey: credentials.apiKey } : {}),
        ...(credentials.password ? { password: credentials.password } : {}),
      }),
    ),
    hint: credentials.apiKey ? serviceKeyHint(credentials.apiKey) : '',
    config: openSubtitlesConfigRecord({ username: credentials.username ?? '' }),
    updatedAt: now,
  };
  await db
    .insert(serviceKeys)
    .values({ ...values, createdAt: now })
    .onConflictDoUpdate({ target: [serviceKeys.userId, serviceKeys.service], set: values });
}
