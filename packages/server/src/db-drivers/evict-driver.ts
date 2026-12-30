import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { driverCache } from './driver-cache';

export async function evictDriver(keyPrefix: string): Promise<void> {
  for (const [key, driver] of driverCache) {
    if (key.startsWith(keyPrefix)) {
      driverCache.delete(key);
      await driver.close().catch((error: unknown) => {
        ignoreCaughtError(
          'evict driver',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
    }
  }
}
