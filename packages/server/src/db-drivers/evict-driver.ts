import { driverCache } from './driver-cache';

export async function evictDriver(keyPrefix: string): Promise<void> {
  for (const [key, driver] of driverCache) {
    if (key.startsWith(keyPrefix)) {
      driverCache.delete(key);
      await driver.close().catch(() => undefined);
    }
  }
}
