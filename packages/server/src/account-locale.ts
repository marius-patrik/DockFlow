import { resolveAccountLocale } from '@dockflow/client/lib/date-time/resolve-account-locale';
import { resolveTimeZone } from '@dockflow/client/lib/date-time/resolve-time-zone';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { eq } from 'drizzle-orm';
import { requireDb } from './require-db';
import { readUserSettingValues } from './settings-rows/read-user-setting-values';

/**
 * Account locale server-side (anyone programme): exports and
 * schedules format through the account's `general.language` +
 * `general.region` + `general.timeZone` settings, never the server
 * process locale. Unset keys resolve to English in UTC — the client
 * seeds the real values from the browser on first run.
 */
export async function accountLocaleFor(
  userId: string,
): Promise<{ locale: string; timeZone: string }> {
  try {
    const db = requireDb();
    const data = await readUserSettingValues(db, userId, [
      'general.language',
      'general.region',
      'general.timeZone',
    ]);
    return {
      locale: resolveAccountLocale(data['general.language'], data['general.region']),
      timeZone: resolveTimeZone(data['general.timeZone'], 'UTC'),
    };
  } catch (error) {
    ignoreCaughtError(
      'account locale for in account locale',
      error,
      'optional status query; the fallback reports unknown',
    );
    return { locale: 'en', timeZone: 'UTC' };
  }
}
